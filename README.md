# Smart Hostel Complaint Automation System

A production-style college hostel maintenance & complaint management platform featuring **AI-powered triage**, **n8n workflow automation**, **automatic SLA monitoring**, **recurring issue detection**, **role-based access control (Student / Staff / Warden)**, **multi-channel notifications (In-App, Telegram, Email)**, and **CSV/PDF reporting**.

## Key Features

- **Role-Based Portals**: Dedicated workflows for **Students** (submit, upload photo, track timeline, comment, confirm/rate, reopen), **Hostel Staff** (SLA queue, start work, upload fix proof, resolve), and **Admin / Warden** (campus analytics, manual reassignment, category/block/staff management, report exports).
- **AI Complaint Classification**: Automatically analyzes complaint text via server-side Gemini AI (`gemini-4-hydrogen`) and outputs structured JSON (`category`, `priority`, `reason`, `recommended_department`, `suggested_action`).
- **Unique Sequential IDs**: Atomic complaint numbering in `HST-YYYY-NNNNN` format (e.g., `HST-2026-00001`).
- **SLA Deadline Engine**: Automatic resolution targets (`CRITICAL: 2h`, `HIGH: 12h`, `MEDIUM: 24h`, `LOW: 48h`) with live countdowns and overdue escalation.
- **Recurring Complaint Detection & AI Analytics**: Flags rooms reporting repeated issues in the same category and generates AI-backed preventive maintenance advisories.
- **n8n Workflows & Multi-Channel Alerts**: Includes importable n8n workflows (`complaint-workflow.json`, `notification-workflow.json`, `sla-workflow.json`) plus Telegram Bot and SMTP Email integrations.
- **Report Exports**: Daily, Weekly, Monthly, and All-Time exports in both **CSV** and **PDF** formats.

## System Architecture

```mermaid
flowchart LR
    A[Student Submits Complaint] --> B[Express REST API]
    B --> C[Gemini AI Classification JSON]
    C --> D[Unique ID + SLA Calculator]
    D --> E[Department Staff Auto-Assignment]
    E --> F[Firestore / PostgreSQL Storage]
    E --> G[n8n Webhook + Telegram + Email]
    F --> H[Staff Resolves & Uploads Proof]
    H --> I[Student Confirms & Rates / Reopens]
    I --> J[Complaint Closed + Analytics]
```

## Technology Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Recharts, Lucide Icons, jsPDF
- **Backend**: Node.js, Express.js, Helmet, Rate Limiter, Multer (validated uploads), Nodemailer
- **AI Engine**: Google `@google/genai` SDK (`gemini-4-hydrogen`, server-side structured JSON)
- **Database**: Firebase Firestore (live cloud persistence with Eight-Pillar security rules) + PostgreSQL 16 schema & seed (`database/schema.sql`, `database/seed.sql`) for self-hosted Docker deployments
- **Automation**: Built-in automation dispatcher + n8n workflows (`n8n/*.json`)

## Quick Start

```bash
npm install
cp .env.example .env
npm run dev
```

Or run the complete Docker stack (App + PostgreSQL + n8n):

```bash
docker compose up -d
```

## Project Documentation

- [System Architecture](docs/architecture.md)
- [REST API Reference](docs/api.md)
- [Setup & Deployment Guide](docs/setup.md)
- [Security Specification](security_spec.md)

## Testing

```bash
npm test
npx tsx --test tests/firestore.rules.test.ts
npm run lint
npm run lint:rules
```
