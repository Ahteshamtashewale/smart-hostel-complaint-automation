import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  buildComplaintsCsv,
  calculateSlaDeadline,
  detectRecurringComplaints,
  escapeCsvCell,
  findResponsibleStaff,
  formatComplaintNumber,
  isComplaintOverdue,
  isRoomIssueRecurring,
} from '../src/lib/domain.ts';
import { Complaint, DEFAULT_STAFF_ROSTER } from '../src/types/hostel.ts';

test('Unique Complaint ID formatting matches HST-YYYY-NNNNN', () => {
  assert.equal(formatComplaintNumber(1, 2026), 'HST-2026-00001');
  assert.equal(formatComplaintNumber(21, 2026), 'HST-2026-00021');
  assert.equal(formatComplaintNumber(12345, 2026), 'HST-2026-12345');
  assert.match(formatComplaintNumber(9, 2026), /^HST-[0-9]{4}-[0-9]{5}$/);
});

test('SLA deadline calculation enforces LOW=48h, MEDIUM=24h, HIGH=12h, CRITICAL=2h', () => {
  const baseMs = Date.UTC(2026, 11, 7, 10, 0, 0);
  const hour = 3600 * 1000;

  assert.equal(calculateSlaDeadline('LOW', baseMs).slaHours, 48);
  assert.equal(calculateSlaDeadline('LOW', baseMs).slaDeadlineMs, baseMs + 48 * hour);

  assert.equal(calculateSlaDeadline('MEDIUM', baseMs).slaHours, 24);
  assert.equal(calculateSlaDeadline('MEDIUM', baseMs).slaDeadlineMs, baseMs + 24 * hour);

  assert.equal(calculateSlaDeadline('HIGH', baseMs).slaHours, 12);
  assert.equal(calculateSlaDeadline('HIGH', baseMs).slaDeadlineMs, baseMs + 12 * hour);

  assert.equal(calculateSlaDeadline('CRITICAL', baseMs).slaHours, 2);
  assert.equal(calculateSlaDeadline('CRITICAL', baseMs).slaDeadlineMs, baseMs + 2 * hour);
});

test('Overdue SLA detection flags active breached complaints and ignores resolved/closed ones', () => {
  const now = Date.now();
  assert.equal(isComplaintOverdue({ status: 'IN_PROGRESS', slaDeadlineMs: now - 1000 }, now), true);
  assert.equal(isComplaintOverdue({ status: 'ASSIGNED', slaDeadlineMs: now + 60000 }, now), false);
  assert.equal(isComplaintOverdue({ status: 'RESOLVED', slaDeadlineMs: now - 10000 }, now), false);
  assert.equal(isComplaintOverdue({ status: 'CLOSED', slaDeadlineMs: now - 10000 }, now), false);
});

test('Automatic staff assignment routes categories to matching technicians or returns null for warden escalation', () => {
  const roster = DEFAULT_STAFF_ROSTER.map((s) => ({ ...s, active: true }));

  const elec = findResponsibleStaff('Electrical', 'Electrical Maintenance', roster);
  assert.equal(elec?.department, 'Electrical Maintenance');

  const wifi = findResponsibleStaff('Internet/WiFi', 'Network Administration', roster);
  assert.equal(wifi?.department, 'Network Administration');

  const plumbing = findResponsibleStaff('Plumbing', undefined, roster);
  assert.equal(plumbing?.department, 'Plumbing Maintenance');

  const unassigned = findResponsibleStaff('Solar Panel Array', 'Unknown Dept', roster);
  assert.equal(unassigned, null);
});

test('Recurring complaint detection identifies repeated room + category reports', () => {
  const base: Complaint = {
    id: 'c1',
    complaintNumber: 'HST-2026-00001',
    studentUid: 'u1',
    studentName: 'Student',
    studentId: 'CS01',
    hostelBlock: 'A Block (North Wing)',
    roomNumber: '204',
    title: 'WiFi down',
    description: 'WiFi not working',
    category: 'Internet/WiFi',
    priority: 'HIGH',
    status: 'IN_PROGRESS',
    slaHours: 12,
    slaDeadlineMs: Date.now() + 3600000,
    isOverdue: false,
    isRecurring: false,
    reopenCount: 0,
  };

  const list: Complaint[] = [
    base,
    { ...base, id: 'c2', complaintNumber: 'HST-2026-00002' },
    { ...base, id: 'c3', complaintNumber: 'HST-2026-00003', roomNumber: '305' },
  ];

  const alerts = detectRecurringComplaints(list, 2);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].roomNumber, '204');
  assert.equal(alerts[0].occurrences, 2);
  assert.equal(isRoomIssueRecurring(list, 'A Block (North Wing)', '204', 'Internet/WiFi'), true);
  assert.equal(isRoomIssueRecurring(list, 'B Block', '101', 'Plumbing'), false);
});

test('CSV export neutralizes spreadsheet formula injection', () => {
  assert.equal(escapeCsvCell('=CMD()'), `"'=CMD()"`);
  const csv = buildComplaintsCsv([]);
  assert.ok(csv.startsWith('"Complaint ID"'));
});

test('All three n8n workflow JSON files parse cleanly with connected nodes', () => {
  const workflowFiles = [
    'n8n/complaint-workflow.json',
    'n8n/notification-workflow.json',
    'n8n/sla-workflow.json',
  ];

  for (const rel of workflowFiles) {
    const raw = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
    const parsed = JSON.parse(raw) as { name: string; nodes: unknown[]; connections: Record<string, unknown> };
    assert.ok(parsed.name.length > 0, `${rel} must have a name`);
    assert.ok(Array.isArray(parsed.nodes) && parsed.nodes.length >= 3, `${rel} must contain nodes`);
    assert.ok(Object.keys(parsed.connections).length >= 2, `${rel} must define node connections`);
  }
});

test('PostgreSQL schema defines all 13 required tables', () => {
  const sql = fs.readFileSync(path.resolve(process.cwd(), 'database/schema.sql'), 'utf8');
  const requiredTables = [
    'users',
    'students',
    'staff',
    'hostel_blocks',
    'rooms',
    'complaints',
    'complaint_categories',
    'complaint_assignments',
    'complaint_comments',
    'complaint_attachments',
    'notifications',
    'complaint_history',
    'ratings',
  ];
  for (const tbl of requiredTables) {
    assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS ${tbl}\\b`), `Missing table ${tbl}`);
  }
});
