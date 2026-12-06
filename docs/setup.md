# Local & Docker Setup Guide

## 1. Local Development Setup

```bash
# Install dependencies
npm install

# Copy environment template and populate keys
cp .env.example .env

# Run full-stack Express + Vite dev server on port 3000
npm run dev
```

Open `http://localhost:3000` and sign in with Google.

## 2. Docker Compose Setup (App + PostgreSQL + n8n)

```bash
# Configure POSTGRES_PASSWORD and GEMINI_API_KEY in .env
cp .env.example .env

# Start full stack
docker compose up -d
```

Services started:
- **Web App & API**: `http://localhost:3000`
- **n8n Automation Studio**: `http://localhost:5678`
- **PostgreSQL 16**: `localhost:5432` (auto-initialized from `database/schema.sql` and `database/seed.sql`)

## 3. Importing n8n Workflows
1. Open n8n at `http://localhost:5678`.
2. Click **Import from File** and import:
   - `n8n/complaint-workflow.json`
   - `n8n/notification-workflow.json`
   - `n8n/sla-workflow.json`
3. Configure PostgreSQL, Telegram Bot, and SMTP credentials in n8n and toggle each workflow **Active**.

## 4. Running Automated Tests & Rules Checks

```bash
npm test
npx tsx --test tests/firestore.rules.test.ts
npm run lint
npm run lint:rules
```
