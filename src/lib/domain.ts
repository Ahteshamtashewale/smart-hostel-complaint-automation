import {
  Complaint,
  ComplaintPriority,
  DEFAULT_CATEGORIES,
  RecurringAlert,
  SLA_HOURS_BY_PRIORITY,
  StaffDirectoryEntry,
} from '../types/hostel.ts';

/**
 * Generates a unique hostel complaint identifier in HST-YYYY-NNNNN format.
 */
export function formatComplaintNumber(sequence: number, year = new Date().getFullYear()): string {
  const safeSeq = Math.max(1, Math.floor(sequence));
  return `HST-${year}-${String(safeSeq).padStart(5, '0')}`;
}

/**
 * Calculates SLA hours and deadline epoch milliseconds based on priority.
 * LOW: 48h, MEDIUM: 24h, HIGH: 12h, CRITICAL: 2h.
 */
export function calculateSlaDeadline(
  priority: ComplaintPriority,
  createdAtMs = Date.now(),
): { slaHours: number; slaDeadlineMs: number } {
  const slaHours = SLA_HOURS_BY_PRIORITY[priority] ?? 24;
  const slaDeadlineMs = createdAtMs + slaHours * 60 * 60 * 1000;
  return { slaHours, slaDeadlineMs };
}

/**
 * Evaluates whether a complaint has breached its SLA deadline.
 */
export function isComplaintOverdue(
  complaint: Pick<Complaint, 'status' | 'slaDeadlineMs'>,
  nowMs = Date.now(),
): boolean {
  if (complaint.status === 'RESOLVED' || complaint.status === 'STUDENT_CONFIRMATION' || complaint.status === 'CLOSED') {
    return false;
  }
  return nowMs > complaint.slaDeadlineMs;
}

/**
 * Computes human-readable SLA remaining or overdue time string.
 */
export function formatSlaCountdown(
  complaint: Pick<Complaint, 'status' | 'slaDeadlineMs'>,
  nowMs = Date.now(),
): { label: string; breached: boolean; urgent: boolean } {
  if (complaint.status === 'CLOSED') {
    return { label: 'Closed', breached: false, urgent: false };
  }
  if (complaint.status === 'RESOLVED' || complaint.status === 'STUDENT_CONFIRMATION') {
    return { label: 'Awaiting Confirmation', breached: false, urgent: false };
  }

  const diffMs = complaint.slaDeadlineMs - nowMs;
  const absMinutes = Math.round(Math.abs(diffMs) / 60000);
  const hours = Math.floor(absMinutes / 60);
  const minutes = absMinutes % 60;

  if (diffMs < 0) {
    return {
      label: hours > 0 ? `Overdue by ${hours}h ${minutes}m` : `Overdue by ${minutes}m`,
      breached: true,
      urgent: true,
    };
  }

  return {
    label: hours > 0 ? `${hours}h ${minutes}m left` : `${minutes}m left`,
    breached: false,
    urgent: diffMs < 2 * 60 * 60 * 1000,
  };
}

/**
 * Resolves the best active staff member for a complaint category/department.
 */
export function findResponsibleStaff(
  category: string,
  recommendedDepartment: string | undefined,
  staffList: StaffDirectoryEntry[],
): StaffDirectoryEntry | null {
  const activeStaff = staffList.filter((s) => s.active);
  if (activeStaff.length === 0) return null;

  const normalizedCat = category.trim().toLowerCase();
  const normalizedDept = (recommendedDepartment || '').trim().toLowerCase();

  // 1. Exact specialty match
  const exactSpecialty = activeStaff.find((s) => s.specialty.toLowerCase() === normalizedCat);
  if (exactSpecialty) return exactSpecialty;

  // 2. Department match
  if (normalizedDept) {
    const deptMatch = activeStaff.find(
      (s) =>
        s.department.toLowerCase() === normalizedDept ||
        s.department.toLowerCase().includes(normalizedDept) ||
        normalizedDept.includes(s.department.toLowerCase()),
    );
    if (deptMatch) return deptMatch;
  }

  // 3. Default category -> department lookup
  const defaultCat = DEFAULT_CATEGORIES.find((c) => c.name.toLowerCase() === normalizedCat);
  if (defaultCat) {
    const catDeptMatch = activeStaff.find(
      (s) => s.department.toLowerCase() === defaultCat.department.toLowerCase(),
    );
    if (catDeptMatch) return catDeptMatch;
  }

  return null;
}

/**
 * Detects recurring complaints where the same block + room reports the same category >= threshold times.
 */
export function detectRecurringComplaints(
  complaints: Complaint[],
  threshold = 2,
): RecurringAlert[] {
  const groups = new Map<string, Complaint[]>();

  for (const c of complaints) {
    const key = `${c.hostelBlock.trim().toLowerCase()}::${c.roomNumber.trim().toLowerCase()}::${c.category.trim().toLowerCase()}`;
    const list = groups.get(key) ?? [];
    list.push(c);
    groups.set(key, list);
  }

  const alerts: RecurringAlert[] = [];
  for (const list of groups.values()) {
    if (list.length >= threshold) {
      const sample = list[0];
      alerts.push({
        hostelBlock: sample.hostelBlock,
        roomNumber: sample.roomNumber,
        category: sample.category,
        occurrences: list.length,
        complaintNumbers: list.map((i) => i.complaintNumber),
        recommendation: `Recurring ${sample.category} issue detected in ${sample.hostelBlock}, Room ${sample.roomNumber} (${list.length} reports). Inspect underlying infrastructure rather than temporary repairs.`,
      });
    }
  }

  return alerts.sort((a, b) => b.occurrences - a.occurrences);
}

/**
 * Checks if a new complaint matches an existing room + category history (recurring).
 */
export function isRoomIssueRecurring(
  existingComplaints: Complaint[],
  hostelBlock: string,
  roomNumber: string,
  category: string,
): boolean {
  const b = hostelBlock.trim().toLowerCase();
  const r = roomNumber.trim().toLowerCase();
  const cat = category.trim().toLowerCase();
  const matches = existingComplaints.filter(
    (c) =>
      c.hostelBlock.trim().toLowerCase() === b &&
      c.roomNumber.trim().toLowerCase() === r &&
      c.category.trim().toLowerCase() === cat,
  );
  return matches.length >= 1;
}

/**
 * Escapes CSV cell values safely (also prevents CSV formula injection).
 */
export function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const sanitized = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${sanitized.replace(/"/g, '""')}"`;
}

/**
 * Generates a CSV string for complaint report exports.
 */
export function buildComplaintsCsv(complaints: Complaint[]): string {
  const headers = [
    'Complaint ID',
    'Title',
    'Category',
    'Priority',
    'Status',
    'Hostel Block',
    'Room',
    'Student Name',
    'Student ID',
    'Assigned Staff',
    'Department',
    'SLA Hours',
    'Overdue',
    'Recurring',
    'Rating',
  ];

  const rows = complaints.map((c) => [
    c.complaintNumber,
    c.title,
    c.category,
    c.priority,
    c.status,
    c.hostelBlock,
    c.roomNumber,
    c.studentName,
    c.studentId,
    c.assignedStaffName || 'Unassigned',
    c.assignedDepartment || c.recommendedDepartment || 'General',
    c.slaHours,
    isComplaintOverdue(c) ? 'YES' : 'NO',
    c.isRecurring ? 'YES' : 'NO',
    c.rating ? `${c.rating}/5` : '-',
  ]);

  return [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ].join('\n');
}

/**
 * Extracts epoch ms safely from Firestore Timestamp or number.
 */
export function toEpochMs(value: unknown, fallback = Date.now()): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value && typeof value === 'object') {
    const maybeTs = value as { toMillis?: () => number; seconds?: number };
    if (typeof maybeTs.toMillis === 'function') return maybeTs.toMillis();
    if (typeof maybeTs.seconds === 'number') return maybeTs.seconds * 1000;
  }
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return fallback;
}
