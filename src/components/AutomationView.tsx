import React, { useEffect, useState } from 'react';
import { ArrowRight, Bell, Bot, CheckCircle2, Clock, Database, GitBranch, ShieldCheck, Webhook } from 'lucide-react';
import { AutomationLog } from '../types/hostel.ts';
import { formatDateTime } from './StatusMeta.tsx';

interface Props {
  logs: AutomationLog[];
}

interface HealthData {
  integrations: {
    geminiConfigured: boolean;
    n8nWebhookConfigured: boolean;
    telegramConfigured: boolean;
    emailConfigured: boolean;
  };
}

const WORKFLOW_NODES = [
  { step: '01', name: 'Webhook Trigger', detail: 'Receives student complaint payload', icon: Webhook },
  { step: '02', name: 'Validate & Persist', detail: 'Sanitizes fields & allocates HST-YYYY-NNNNN', icon: Database },
  { step: '03', name: 'AI Classification', detail: 'Gemini returns structured category, priority & reason', icon: Bot },
  { step: '04', name: 'Department Router', detail: 'Matches active staff or escalates to Warden', icon: GitBranch },
  { step: '05', name: 'SLA Calculator', detail: 'Sets 2h / 12h / 24h / 48h escalation deadline', icon: Clock },
  { step: '06', name: 'Multi-Channel Alerts', detail: 'Dispatches In-App, Telegram Bot & Email', icon: Bell },
  { step: '07', name: 'Student Confirmation', detail: 'Verifies repair, captures rating & closes ticket', icon: CheckCircle2 },
];

export function AutomationView({ logs }: Props) {
  const [health, setHealth] = useState<HealthData | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => setHealth(data))
      .catch(() => setHealth(null));
  }, []);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <h2 className="text-lg font-bold text-slate-900">Hostel Complaint Automation (n8n Pipeline)</h2>
        <p className="text-xs text-slate-600 mt-1 max-w-3xl leading-relaxed">
          Every complaint flows through an automated 7-stage pipeline mirrored in the included importable n8n workflow JSONs (<span className="font-mono">n8n/complaint-workflow.json</span>, <span className="font-mono">n8n/notification-workflow.json</span>, and <span className="font-mono">n8n/sla-workflow.json</span>).
        </p>

        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {WORKFLOW_NODES.map((node, idx) => {
            const Icon = node.icon;
            return (
              <div key={node.step} className="p-4 border border-slate-200 rounded-md bg-slate-50/70">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-mono font-semibold text-blue-800">{node.step}</span>
                  <Icon className="w-4 h-4 text-slate-600" />
                </div>
                <div className="text-xs font-bold text-slate-900">{node.name}</div>
                <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">{node.detail}</p>
                {idx < WORKFLOW_NODES.length - 1 && (
                  <div className="mt-2 flex items-center text-[10px] text-slate-400">
                    <ArrowRight className="w-3 h-3 mr-1" />
                    <span>Next node</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Connected Integrations Matrix */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="flex items-center gap-2 mb-4">
            <ShieldCheck className="w-4 h-4 text-blue-800" />
            <h3 className="text-sm font-bold text-slate-900">Integration Channel Configuration</h3>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {[
              {
                name: 'Gemini AI Classifier & Analytics',
                active: health?.integrations.geminiConfigured ?? false,
                hint: 'Server-side structured JSON triage via GEMINI_API_KEY',
              },
              {
                name: 'n8n External Webhook Forwarding',
                active: health?.integrations.n8nWebhookConfigured ?? false,
                hint: 'Optional N8N_WEBHOOK_URL (built-in engine runs automatically)',
              },
              {
                name: 'Telegram Bot Staff & Warden Alerts',
                active: health?.integrations.telegramConfigured ?? false,
                hint: 'Configure TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID in server env',
              },
              {
                name: 'SMTP Email Dispatch',
                active: health?.integrations.emailConfigured ?? false,
                hint: 'Configure SMTP_HOST, SMTP_USER & SMTP_PASS in server env',
              },
            ].map((item) => (
              <div key={item.name} className="py-3 flex items-start justify-between gap-4">
                <div>
                  <div className="font-semibold text-slate-900">{item.name}</div>
                  <div className="text-slate-500 mt-0.5">{item.hint}</div>
                </div>
                <span
                  className={`font-mono text-[11px] font-semibold whitespace-nowrap ${
                    item.active ? 'text-emerald-700' : 'text-slate-500'
                  }`}
                >
                  {item.active ? 'Active' : 'Standby'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* SLA Matrix */}
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-4">SLA Escalation Rules</h3>
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 font-semibold">Priority</th>
                <th className="py-2 font-semibold">Deadline</th>
                <th className="py-2 font-semibold">Escalation Path</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr>
                <td className="py-2.5 font-mono font-semibold text-red-700">CRITICAL</td>
                <td className="py-2.5 font-mono tabular-nums">2 hours</td>
                <td className="py-2.5 text-slate-600">Immediate Telegram + Chief Warden</td>
              </tr>
              <tr>
                <td className="py-2.5 font-mono font-semibold text-amber-700">HIGH</td>
                <td className="py-2.5 font-mono tabular-nums">12 hours</td>
                <td className="py-2.5 text-slate-600">Assigned Staff + Block Warden</td>
              </tr>
              <tr>
                <td className="py-2.5 font-mono font-semibold text-blue-700">MEDIUM</td>
                <td className="py-2.5 font-mono tabular-nums">24 hours</td>
                <td className="py-2.5 text-slate-600">Department Staff + Reminder at 80%</td>
              </tr>
              <tr>
                <td className="py-2.5 font-mono font-semibold text-slate-600">LOW</td>
                <td className="py-2.5 font-mono tabular-nums">48 hours</td>
                <td className="py-2.5 text-slate-600">Routine Maintenance Queue</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Execution Audit Log */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h3 className="text-sm font-bold text-slate-900">Recent Workflow Executions ({logs.length})</h3>
        </div>
        {logs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            No workflow execution logs yet. Submit a complaint to trigger the automation pipeline.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 px-4 font-semibold">Complaint ID</th>
                  <th className="py-2.5 px-4 font-semibold">Trigger</th>
                  <th className="py-2.5 px-4 font-semibold">Execution Summary</th>
                  <th className="py-2.5 px-4 font-semibold">Result</th>
                  <th className="py-2.5 px-4 text-right font-semibold">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-4 font-mono font-semibold text-blue-900 whitespace-nowrap">
                      {log.complaintNumber}
                    </td>
                    <td className="py-2.5 px-4 font-mono text-slate-700 whitespace-nowrap">{log.triggerEvent}</td>
                    <td className="py-2.5 px-4 text-slate-700">{log.summary}</td>
                    <td className="py-2.5 px-4 font-mono font-semibold text-emerald-700 whitespace-nowrap">
                      {log.status}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-slate-500 whitespace-nowrap tabular-nums">
                      {formatDateTime(log.createdAtMs)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
