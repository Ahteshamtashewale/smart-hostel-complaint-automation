# REST API Reference

Base URL: `http://localhost:3000/api`

## Health & Integration Status
- `GET /api/health`
  Returns service status and configured server integration flags (`geminiConfigured`, `n8nWebhookConfigured`, `telegramConfigured`, `emailConfigured`).

## AI Classification & Analytics
- `POST /api/ai/classify`
  - **Body**: `{ "title": string, "description": string, "preferredCategory"?: string, "availableCategories"?: string[] }`
  - **Response**:
    ```json
    {
      "category": "Electrical",
      "priority": "CRITICAL",
      "reason": "Electrical sparking poses an immediate fire and safety risk.",
      "recommended_department": "Electrical Maintenance",
      "suggested_action": "Isolate room MCB and replace damaged 16A wall socket.",
      "slaHours": 2,
      "slaDeadlineMs": 1796590000000
    }
    ```

- `POST /api/ai/analytics`
  - **Body**: `{ "complaints": ComplaintSummary[], "staff": StaffSummary[] }`
  - **Response**: Structured AI hotspots, preventive maintenance recommendations, and staff workload advisory.

## Automation & Multi-Channel Notifications
- `POST /api/automation/dispatch`
  - **Body**: `{ "event": string, "complaintNumber": string, "title": string, "category": string, "priority": string, "hostelBlock": string, "roomNumber": string, "assignedStaffName"?: string, "assignedDepartment"?: string, "slaHours": number, "studentEmail"?: string }`
  - Forwards payload to `N8N_WEBHOOK_URL` (if configured), sends Telegram alert via `TELEGRAM_BOT_TOKEN` + `TELEGRAM_CHAT_ID`, and sends SMTP email via `SMTP_*`.

## Validated File Uploads
- `POST /api/uploads` (`multipart/form-data`, field `image`)
  - Validates MIME type (`image/jpeg`, `image/png`, `image/webp`) and max size (`5 MB`).
  - Returns `{ "url": "/api/uploads/<safeFilename>", "filename": "...", "size": 12345, "mimeType": "image/jpeg" }`.
- `GET /api/uploads/:filename`
  - Serves validated uploaded image with strict path confinement.

## Standalone JWT Utilities
- `POST /api/auth/verify-token` — Validates `Authorization: Bearer <token>` JWT tokens for webhook/service integrations.
- `POST /api/auth/hash-check` — Verifies bcrypt password hashing pipeline.
