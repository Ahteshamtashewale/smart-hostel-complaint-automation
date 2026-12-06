import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import nodemailer from 'nodemailer';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { GoogleGenAI, Type } from '@google/genai';
import { createServer as createViteServer } from 'vite';
import {
  AIClassificationResult,
  AIAnalyticsInsight,
  ComplaintPriority,
  DEFAULT_CATEGORIES,
} from './src/types/hostel.ts';
import { calculateSlaDeadline, detectRecurringComplaints } from './src/lib/domain.ts';

const PORT = 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Runtime-ephemeral fallback secret if JWT_SECRET is not provided in environment
const JWT_SECRET = process.env.JWT_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

// Validated uploads directory (isolated outside source tree)
const UPLOAD_DIR = path.resolve('/tmp/hostel-complaint-uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const extMap: Record<string, string> = {
      'image/jpeg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp',
    };
    const ext = extMap[file.mimetype] || '.jpg';
    const safeName = `${Date.now()}_${crypto.randomBytes(8).toString('hex')}${ext}`;
    cb(null, safeName);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
      cb(new Error('Only JPEG, PNG, and WebP images are permitted.'));
      return;
    }
    cb(null, true);
  },
});

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isValidExternalHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    // Block cloud metadata endpoint
    if (host === '169.254.169.254' || host === 'metadata.google.internal') return false;
    return true;
  } catch {
    return false;
  }
}

async function classifyComplaintWithAI(params: {
  title: string;
  description: string;
  preferredCategory?: string;
  availableCategories?: string[];
}): Promise<AIClassificationResult> {
  const ai = getGeminiClient();
  const categoryList =
    params.availableCategories && params.availableCategories.length > 0
      ? params.availableCategories
      : DEFAULT_CATEGORIES.map((c) => c.name);

  const prompt = `You are a hostel complaint classification assistant for a university residential campus.

Analyze the hostel complaint carefully and return ONLY valid JSON matching the requested schema.

Determine:
1. category: Best matching category from the available categories list.
2. priority: Strictly one of LOW, MEDIUM, HIGH, CRITICAL.
   - CRITICAL: Immediate fire, electrical sparking, gas/structural hazard, severe security threat, or life safety risk (2h SLA).
   - HIGH: Entire block/floor outage (e.g. WiFi down for whole block, total water outage, major mess hygiene failure) (12h SLA).
   - MEDIUM: Room-level essential utility issue (leaking tap, broken lock, malfunctioning fan/geyser) (24h SLA).
   - LOW: Minor non-urgent issue (single tube light flickering, minor furniture squeak, cosmetic request) (48h SLA).
3. reason: Concise 1-sentence technical explanation for the chosen category and priority.
4. recommended_department: Exact responsible campus maintenance department (e.g. "Electrical Maintenance", "Plumbing Maintenance", "Network Administration", "Housekeeping & Cleaning", "Mess Management", "Campus Security", "Civil & Room Maintenance", "Water Works & Utilities", "Carpentry & Furniture", "Facility Services", "General Hostel Administration").
5. suggested_action: Practical immediate action for the assigned technician.

Available categories:
${categoryList.join(', ')}

Student-selected category hint (optional, override if clearly wrong): ${params.preferredCategory || 'None'}
Complaint Title: ${params.title}
Complaint Description: ${params.description}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          category: { type: Type.STRING },
          priority: {
            type: Type.STRING,
            enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
          },
          reason: { type: Type.STRING },
          recommended_department: { type: Type.STRING },
          suggested_action: { type: Type.STRING },
        },
        required: ['category', 'priority', 'reason', 'recommended_department', 'suggested_action'],
      },
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error('AI classification returned an empty response.');
  }

  const parsed = JSON.parse(text) as AIClassificationResult;
  const validPriorities: ComplaintPriority[] = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
  const priority: ComplaintPriority = validPriorities.includes(parsed.priority)
    ? parsed.priority
    : 'MEDIUM';

  return {
    category: parsed.category || params.preferredCategory || 'Other',
    priority,
    reason: parsed.reason || 'Classified automatically based on complaint description.',
    recommended_department: parsed.recommended_department || 'General Hostel Administration',
    suggested_action: parsed.suggested_action || 'Inspect reported issue on site and log resolution notes.',
  };
}

async function generateAnalyticsInsightsWithAI(summaryPayload: {
  total: number;
  open: number;
  overdue: number;
  critical: number;
  byCategory: Record<string, number>;
  byBlock: Record<string, number>;
  recurringAlerts: Array<{
    hostelBlock: string;
    roomNumber: string;
    category: string;
    occurrences: number;
  }>;
  avgResolutionHours: number;
  staffWorkload: Array<{ name: string; department: string; openCount: number; resolvedCount: number }>;
}): Promise<AIAnalyticsInsight> {
  const ai = getGeminiClient();

  const prompt = `You are a senior university hostel facilities operations analyst.
Review the following structured maintenance dataset and produce actionable preventive maintenance insights, hotspot risk assessments, and staff workload guidance.

Dataset:
${JSON.stringify(summaryPayload, null, 2)}

Return ONLY valid JSON matching the schema. Be specific with exact block names, room numbers, percentages, and concrete preventive maintenance recommendations grounded strictly in the provided data.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          headline: { type: Type.STRING },
          summary: { type: Type.STRING },
          hotspots: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                location: { type: Type.STRING },
                category: { type: Type.STRING },
                count: { type: Type.NUMBER },
                riskLevel: { type: Type.STRING, enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] },
                recommendation: { type: Type.STRING },
              },
              required: ['location', 'category', 'count', 'riskLevel', 'recommendation'],
            },
          },
          preventiveActions: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          workloadAdvisory: { type: Type.STRING },
        },
        required: ['headline', 'summary', 'hotspots', 'preventiveActions', 'workloadAdvisory'],
      },
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error('AI analytics returned an empty response.');
  }
  return JSON.parse(text) as AIAnalyticsInsight;
}

async function sendTelegramAlert(message: string): Promise<{ sent: boolean; detail: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  if (!token || !chatId) {
    return { sent: false, detail: 'Telegram credentials not configured in environment' };
  }

  try {
    const resp = await fetch(`https://api.telegram.org/bot${encodeURIComponent(token)}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: message,
      }),
    });
    if (!resp.ok) {
      return { sent: false, detail: `Telegram API returned HTTP ${resp.status}` };
    }
    return { sent: true, detail: 'Delivered via Telegram Bot API' };
  } catch (err) {
    return {
      sent: false,
      detail: err instanceof Error ? err.message : 'Telegram network delivery failed',
    };
  }
}

async function sendEmailAlert(params: {
  to?: string;
  subject: string;
  text: string;
}): Promise<{ sent: boolean; detail: string }> {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  const recipient = params.to || user;

  if (!host || !user || !pass || !recipient) {
    return { sent: false, detail: 'SMTP email credentials not configured in environment' };
  }

  try {
    const transporter = nodemailer.createTransport({
      host,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: { user, pass },
    });
    await transporter.sendMail({
      from: process.env.SMTP_FROM || user,
      to: recipient,
      subject: params.subject,
      text: params.text,
    });
    return { sent: true, detail: `Email delivered to ${recipient}` };
  } catch (err) {
    return {
      sent: false,
      detail: err instanceof Error ? err.message : 'SMTP delivery failed',
    };
  }
}

async function triggerN8nWebhook(payload: Record<string, unknown>): Promise<{ sent: boolean; detail: string }> {
  const webhookUrl = process.env.N8N_WEBHOOK_URL?.trim();
  if (!webhookUrl) {
    return { sent: false, detail: 'Using built-in automation engine (N8N_WEBHOOK_URL optional)' };
  }
  if (!isValidExternalHttpUrl(webhookUrl)) {
    return { sent: false, detail: 'Invalid N8N_WEBHOOK_URL rejected by security policy' };
  }

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (process.env.N8N_WEBHOOK_SECRET) {
      headers['X-Hostel-Webhook-Secret'] = process.env.N8N_WEBHOOK_SECRET;
    }
    const resp = await fetch(webhookUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });
    return {
      sent: resp.ok,
      detail: resp.ok ? `Dispatched to n8n webhook (HTTP ${resp.status})` : `n8n webhook returned HTTP ${resp.status}`,
    };
  } catch (err) {
    return {
      sent: false,
      detail: err instanceof Error ? err.message : 'n8n webhook unreachable',
    };
  }
}

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  // Security headers (iframe-safe for AI Studio preview)
  app.use(
    helmet({
      frameguard: false,
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'same-origin' },
    }),
  );

  // Strict CORS (same-origin / configured APP_URL)
  const allowedOrigin = process.env.APP_URL?.trim();
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        if (
          origin.startsWith('http://localhost:') ||
          origin.startsWith('http://127.0.0.1:') ||
          (allowedOrigin && origin === allowedOrigin) ||
          origin.endsWith('.run.app')
        ) {
          callback(null, true);
          return;
        }
        callback(new Error('Origin not allowed by CORS policy'));
      },
      credentials: false,
    }),
  );

  app.use(express.json({ limit: '1mb' }));

  // Rate limiting on API routes
  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 120,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please wait a moment and try again.' },
  });
  app.use('/api', apiLimiter);

  // ---------------------------------------------------------
  // Health & Integration Diagnostics
  // ---------------------------------------------------------
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'smart-hostel-complaint-automation',
      timestamp: new Date().toISOString(),
      integrations: {
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
        n8nWebhookConfigured: Boolean(process.env.N8N_WEBHOOK_URL?.trim()),
        telegramConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim() && process.env.TELEGRAM_CHAT_ID?.trim()),
        emailConfigured: Boolean(process.env.SMTP_HOST?.trim() && process.env.SMTP_USER?.trim()),
      },
    });
  });

  // ---------------------------------------------------------
  // Standalone JWT Auth Helpers (for REST API & n8n webhook auth)
  // ---------------------------------------------------------
  app.post('/api/auth/verify-token', (req: Request, res: Response) => {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      res.status(401).json({ valid: false, error: 'Missing bearer token' });
      return;
    }
    try {
      const decoded = jwt.verify(authHeader.slice(7), JWT_SECRET);
      res.json({ valid: true, claims: decoded });
    } catch {
      res.status(401).json({ valid: false, error: 'Invalid or expired token' });
    }
  });

  app.post('/api/auth/hash-check', async (req: Request, res: Response) => {
    const { password } = req.body as { password?: string };
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }
    const hash = await bcrypt.hash(password, 10);
    const verified = await bcrypt.compare(password, hash);
    res.json({ hashed: true, verified });
  });

  // ---------------------------------------------------------
  // AI Complaint Classification Endpoint (Gemini 4 Hydrogen)
  // ---------------------------------------------------------
  app.post('/api/ai/classify', async (req: Request, res: Response) => {
    try {
      const { title, description, preferredCategory, availableCategories } = req.body as {
        title?: string;
        description?: string;
        preferredCategory?: string;
        availableCategories?: string[];
      };

      if (typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 160) {
        res.status(400).json({ error: 'Complaint title must be between 3 and 160 characters.' });
        return;
      }
      if (typeof description !== 'string' || description.trim().length < 5 || description.trim().length > 2000) {
        res.status(400).json({ error: 'Complaint description must be between 5 and 2000 characters.' });
        return;
      }

      const classification = await classifyComplaintWithAI({
        title: title.trim(),
        description: description.trim(),
        preferredCategory: typeof preferredCategory === 'string' ? preferredCategory.trim() : undefined,
        availableCategories: Array.isArray(availableCategories) ? availableCategories.slice(0, 30) : undefined,
      });

      const sla = calculateSlaDeadline(classification.priority);

      res.json({
        ...classification,
        slaHours: sla.slaHours,
        slaDeadlineMs: sla.slaDeadlineMs,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'AI classification failed.';
      console.error('AI classification error:', message);
      res.status(502).json({ error: message });
    }
  });

  // ---------------------------------------------------------
  // AI Analytics & Preventive Maintenance Insights
  // ---------------------------------------------------------
  app.post('/api/ai/analytics', async (req: Request, res: Response) => {
    try {
      const { complaints, staff } = req.body as {
        complaints?: Array<Record<string, unknown>>;
        staff?: Array<{ name: string; department: string }>;
      };

      if (!Array.isArray(complaints) || complaints.length === 0) {
        res.status(400).json({ error: 'Provide at least one complaint record to run AI analytics.' });
        return;
      }

      const bounded = complaints.slice(0, 200);
      const byCategory: Record<string, number> = {};
      const byBlock: Record<string, number> = {};
      let open = 0;
      let overdue = 0;
      let critical = 0;
      let resolvedDurationSum = 0;
      let resolvedDurationCount = 0;
      const staffStats = new Map<string, { name: string; department: string; openCount: number; resolvedCount: number }>();

      for (const s of staff ?? []) {
        staffStats.set(s.name, { name: s.name, department: s.department, openCount: 0, resolvedCount: 0 });
      }

      const nowMs = Date.now();
      for (const c of bounded) {
        const cat = String(c.category || 'Other');
        const block = String(c.hostelBlock || 'Unknown');
        const status = String(c.status || 'SUBMITTED');
        const priority = String(c.priority || 'MEDIUM');
        const slaDeadlineMs = Number(c.slaDeadlineMs || 0);

        byCategory[cat] = (byCategory[cat] || 0) + 1;
        byBlock[block] = (byBlock[block] || 0) + 1;

        const isClosed = status === 'CLOSED' || status === 'RESOLVED' || status === 'STUDENT_CONFIRMATION';
        if (!isClosed) {
          open += 1;
          if (slaDeadlineMs > 0 && nowMs > slaDeadlineMs) overdue += 1;
        }
        if (priority === 'CRITICAL') critical += 1;

        const createdMs = Number(c.createdAtMs || 0);
        const resolvedMs = Number(c.resolvedAtMs || 0);
        if (createdMs > 0 && resolvedMs > createdMs) {
          resolvedDurationSum += (resolvedMs - createdMs) / 3600000;
          resolvedDurationCount += 1;
        }

        const staffName = String(c.assignedStaffName || '');
        if (staffName) {
          const entry = staffStats.get(staffName) ?? {
            name: staffName,
            department: String(c.assignedDepartment || 'General'),
            openCount: 0,
            resolvedCount: 0,
          };
          if (isClosed) entry.resolvedCount += 1;
          else entry.openCount += 1;
          staffStats.set(staffName, entry);
        }
      }

      const recurring = detectRecurringComplaints(bounded as never[], 2).map((r) => ({
        hostelBlock: r.hostelBlock,
        roomNumber: r.roomNumber,
        category: r.category,
        occurrences: r.occurrences,
      }));

      const insights = await generateAnalyticsInsightsWithAI({
        total: bounded.length,
        open,
        overdue,
        critical,
        byCategory,
        byBlock,
        recurringAlerts: recurring,
        avgResolutionHours:
          resolvedDurationCount > 0 ? Number((resolvedDurationSum / resolvedDurationCount).toFixed(1)) : 0,
        staffWorkload: Array.from(staffStats.values()),
      });

      res.json({ insights, recurringAlerts: recurring });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'AI analytics generation failed.';
      console.error('AI analytics error:', message);
      res.status(502).json({ error: message });
    }
  });

  // ---------------------------------------------------------
  // n8n Workflow & Multi-Channel Notification Dispatch
  // ---------------------------------------------------------
  app.post('/api/automation/dispatch', async (req: Request, res: Response) => {
    try {
      const {
        event,
        complaintNumber,
        title,
        category,
        priority,
        hostelBlock,
        roomNumber,
        assignedStaffName,
        assignedDepartment,
        slaHours,
        studentEmail,
      } = req.body as Record<string, unknown>;

      if (typeof complaintNumber !== 'string' || !complaintNumber) {
        res.status(400).json({ error: 'complaintNumber is required.' });
        return;
      }

      const prefix = priority === 'CRITICAL' ? 'CRITICAL HOSTEL COMPLAINT' : 'HOSTEL COMPLAINT UPDATE';
      const telegramBody = [
        prefix,
        `Complaint ID: ${complaintNumber}`,
        `Category: ${category || 'General'}`,
        `Issue: ${title || 'Maintenance request'}`,
        `Block: ${hostelBlock || '-'} | Room: ${roomNumber || '-'}`,
        `Priority: ${priority || 'MEDIUM'}`,
        `Assigned: ${assignedStaffName || assignedDepartment || 'Warden Escalation'}`,
        `SLA: ${slaHours || 24} Hours`,
      ].join('\n');

      const [n8nResult, telegramResult, emailResult] = await Promise.all([
        triggerN8nWebhook({
          workflow: 'Hostel Complaint Automation',
          event: event || 'COMPLAINT_CREATED',
          complaintNumber,
          title,
          category,
          priority,
          hostelBlock,
          roomNumber,
          assignedStaffName,
          assignedDepartment,
          slaHours,
          timestamp: new Date().toISOString(),
        }),
        sendTelegramAlert(telegramBody),
        sendEmailAlert({
          to: typeof studentEmail === 'string' ? studentEmail : undefined,
          subject: `[${complaintNumber}] ${priority || 'MEDIUM'} — ${title || 'Hostel Complaint'}`,
          text: telegramBody,
        }),
      ]);

      res.json({
        workflowName: 'Hostel Complaint Automation',
        dispatchedAt: new Date().toISOString(),
        telegramPreview: telegramBody,
        channels: {
          n8n: n8nResult,
          telegram: telegramResult,
          email: emailResult,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Automation dispatch failed.';
      res.status(500).json({ error: message });
    }
  });

  // ---------------------------------------------------------
  // Validated Image Upload & Path-Confined Retrieval
  // ---------------------------------------------------------
  app.post('/api/uploads', (req: Request, res: Response) => {
    upload.single('image')(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'File upload rejected.';
        res.status(400).json({ error: message });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'No image file provided.' });
        return;
      }
      res.status(201).json({
        url: `/api/uploads/${req.file.filename}`,
        filename: req.file.filename,
        size: req.file.size,
        mimeType: req.file.mimetype,
      });
    });
  });

  app.get('/api/uploads/:filename', (req: Request, res: Response) => {
    const { filename } = req.params;
    if (!filename || !/^[a-zA-Z0-9_\-]+\.(jpg|jpeg|png|webp)$/.test(filename)) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }
    const resolved = path.resolve(UPLOAD_DIR, filename);
    if (!resolved.startsWith(UPLOAD_DIR + path.sep)) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    if (!fs.existsSync(resolved)) {
      res.status(404).json({ error: 'Attachment not found.' });
      return;
    }
    res.sendFile(resolved);
  });

  // Error handler
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Server error:', err.message);
    res.status(500).json({ error: 'Internal server error.' });
  });

  return app;
}

async function startServer() {
  const app = createApp();

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart Hostel Complaint Automation System running on http://0.0.0.0:${PORT}`);
  });
}

// Allow importing createApp in tests without binding a listening port
if (process.env.VITEST !== 'true' && process.env.NODE_TEST_CONTEXT === undefined) {
  startServer();
}
