# System Architecture — Smart Hostel Complaint Automation System

## High-Level Architecture

```mermaid
flowchart TD
    S[Student / Staff / Warden Browser] -->|HTTPS| FE[React + TypeScript + Tailwind SPA]
    FE -->|Auth & Live Persistence| FB[(Firebase Auth + Cloud Firestore)]
    FE -->|REST API /api/*| BE[Node.js + Express Backend]
    BE -->|Structured JSON Classification & Analytics| AI[Gemini AI API]
    BE -->|Webhook Event Dispatch| N8N[n8n Automation Engine]
    N8N -->|SQL Persistence - Self Hosted| PG[(PostgreSQL 16)]
    N8N -->|Alerts & SLA Escalations| TG[Telegram Bot API]
    N8N -->|Status Emails| SMTP[SMTP Email Server]
    BE -->|Direct Delivery Fallback| TG
    BE -->|Direct Delivery Fallback| SMTP
```

## Complaint Lifecycle State Machine

`SUBMITTED` → `AI_ANALYZING` → `ASSIGNED` → `IN_PROGRESS` → `RESOLVED` / `STUDENT_CONFIRMATION` → `CLOSED`

If the student indicates the issue is not resolved:
`STUDENT_CONFIRMATION` → `REOPENED` → `IN_PROGRESS`

## Security Boundaries
- **Server-Side AI & Secrets**: `GEMINI_API_KEY`, `JWT_SECRET`, `TELEGRAM_BOT_TOKEN`, and SMTP credentials never reach the client bundle.
- **Role-Based Access Control**: Enforced in Firestore Security Rules (`firestore.rules`) with email verification, PII isolation on `/users/{uid}`, terminal state locking on `CLOSED` tickets, and Master Gate checks on subcollections.
- **Upload Hardening**: Image uploads are restricted to JPEG/PNG/WebP up to 5 MB and served through normalized path-confined routes.
