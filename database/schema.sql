-- ============================================================================
-- Smart Hostel Complaint Automation System — PostgreSQL Schema (13 Tables)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('STUDENT', 'STAFF', 'ADMIN');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE complaint_priority AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE complaint_status AS ENUM (
    'SUBMITTED',
    'AI_ANALYZING',
    'ASSIGNED',
    'IN_PROGRESS',
    'RESOLVED',
    'STUDENT_CONFIRMATION',
    'CLOSED',
    'REOPENED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE SEQUENCE IF NOT EXISTS complaint_number_seq START 1 INCREMENT 1;

-- 1. users
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(200) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name VARCHAR(120) NOT NULL,
  role user_role NOT NULL DEFAULT 'STUDENT',
  phone VARCHAR(30),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. hostel_blocks
CREATE TABLE IF NOT EXISTS hostel_blocks (
  id SERIAL PRIMARY KEY,
  code VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(80) NOT NULL,
  warden_name VARCHAR(100) NOT NULL,
  total_floors INT NOT NULL DEFAULT 4,
  total_rooms INT NOT NULL DEFAULT 120,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. rooms
CREATE TABLE IF NOT EXISTS rooms (
  id SERIAL PRIMARY KEY,
  block_id INT NOT NULL REFERENCES hostel_blocks(id) ON DELETE CASCADE,
  room_number VARCHAR(30) NOT NULL,
  floor INT NOT NULL DEFAULT 1,
  capacity INT NOT NULL DEFAULT 2,
  UNIQUE (block_id, room_number)
);

-- 4. students
CREATE TABLE IF NOT EXISTS students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  student_roll_no VARCHAR(40) NOT NULL UNIQUE,
  block_id INT REFERENCES hostel_blocks(id) ON DELETE SET NULL,
  room_id INT REFERENCES rooms(id) ON DELETE SET NULL,
  department VARCHAR(80),
  year_of_study INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. staff
CREATE TABLE IF NOT EXISTS staff (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  employee_code VARCHAR(40) NOT NULL UNIQUE,
  department VARCHAR(80) NOT NULL,
  specialty VARCHAR(80) NOT NULL,
  telegram_chat_id VARCHAR(64),
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. complaint_categories
CREATE TABLE IF NOT EXISTS complaint_categories (
  id SERIAL PRIMARY KEY,
  name VARCHAR(80) NOT NULL UNIQUE,
  department VARCHAR(80) NOT NULL,
  default_sla_hours INT NOT NULL DEFAULT 24,
  description VARCHAR(300),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. complaints
CREATE TABLE IF NOT EXISTS complaints (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_number VARCHAR(30) NOT NULL UNIQUE DEFAULT (
    'HST-' || EXTRACT(YEAR FROM NOW())::INT || '-' || LPAD(nextval('complaint_number_seq')::TEXT, 5, '0')
  ),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE RESTRICT,
  category_id INT REFERENCES complaint_categories(id) ON DELETE SET NULL,
  title VARCHAR(160) NOT NULL,
  description TEXT NOT NULL,
  hostel_block VARCHAR(80) NOT NULL,
  room_number VARCHAR(30) NOT NULL,
  priority complaint_priority NOT NULL DEFAULT 'MEDIUM',
  status complaint_status NOT NULL DEFAULT 'SUBMITTED',
  assigned_to UUID REFERENCES staff(id) ON DELETE SET NULL,
  ai_category VARCHAR(80),
  ai_reason TEXT,
  suggested_action TEXT,
  is_overdue BOOLEAN NOT NULL DEFAULT FALSE,
  is_recurring BOOLEAN NOT NULL DEFAULT FALSE,
  reopen_count INT NOT NULL DEFAULT 0,
  sla_deadline TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  closed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
CREATE INDEX IF NOT EXISTS idx_complaints_priority ON complaints(priority);
CREATE INDEX IF NOT EXISTS idx_complaints_room_cat ON complaints(hostel_block, room_number, category_id);
CREATE INDEX IF NOT EXISTS idx_complaints_sla ON complaints(sla_deadline) WHERE status NOT IN ('RESOLVED', 'STUDENT_CONFIRMATION', 'CLOSED');

-- 8. complaint_assignments
CREATE TABLE IF NOT EXISTS complaint_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id UUID NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  assigned_by UUID REFERENCES users(id) ON DELETE SET NULL,
  assignment_type VARCHAR(20) NOT NULL DEFAULT 'AUTO',
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. complaint_comments
CREATE TABLE IF NOT EXISTS complaint_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id UUID NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. complaint_attachments
CREATE TABLE IF NOT EXISTS complaint_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id UUID NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  uploaded_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  attachment_type VARCHAR(30) NOT NULL DEFAULT 'ISSUE_PHOTO',
  file_url VARCHAR(500) NOT NULL,
  mime_type VARCHAR(60) NOT NULL,
  file_size_bytes INT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. notifications
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  complaint_id UUID REFERENCES complaints(id) ON DELETE CASCADE,
  channel VARCHAR(20) NOT NULL DEFAULT 'IN_APP',
  severity VARCHAR(20) NOT NULL DEFAULT 'INFO',
  title VARCHAR(140) NOT NULL,
  message TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. complaint_history
CREATE TABLE IF NOT EXISTS complaint_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id UUID NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_label VARCHAR(120) NOT NULL,
  action VARCHAR(160) NOT NULL,
  from_status VARCHAR(40),
  to_status VARCHAR(40),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 13. ratings
CREATE TABLE IF NOT EXISTS ratings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  complaint_id UUID NOT NULL UNIQUE REFERENCES complaints(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  score INT NOT NULL CHECK (score BETWEEN 1 AND 5),
  feedback TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
