import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Complaint } from '../types/hostel.ts';
import { buildComplaintsCsv, isComplaintOverdue } from './domain.ts';

export type ReportPeriod = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'ALL';

export function filterComplaintsByPeriod(complaints: Complaint[], period: ReportPeriod): Complaint[] {
  if (period === 'ALL') return complaints;
  const now = Date.now();
  const windowMs: Record<Exclude<ReportPeriod, 'ALL'>, number> = {
    DAILY: 24 * 60 * 60 * 1000,
    WEEKLY: 7 * 24 * 60 * 60 * 1000,
    MONTHLY: 30 * 24 * 60 * 60 * 1000,
  };
  const cutoff = now - windowMs[period];
  return complaints.filter((c) => (c.createdAtMs ?? now) >= cutoff);
}

export function downloadComplaintsCsvReport(complaints: Complaint[], period: ReportPeriod): void {
  const filtered = filterComplaintsByPeriod(complaints, period);
  const csv = buildComplaintsCsv(filtered);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `hostel-complaints-${period.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function downloadComplaintsPdfReport(complaints: Complaint[], period: ReportPeriod): void {
  const filtered = filterComplaintsByPeriod(complaints, period);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });

  const total = filtered.length;
  const resolved = filtered.filter((c) => c.status === 'RESOLVED' || c.status === 'STUDENT_CONFIRMATION' || c.status === 'CLOSED').length;
  const pending = total - resolved;
  const overdue = filtered.filter((c) => isComplaintOverdue(c)).length;
  const critical = filtered.filter((c) => c.priority === 'CRITICAL').length;

  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text('Smart Hostel Complaint Automation System', 40, 42);

  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Operations Report (${period})  ·  Generated ${new Date().toLocaleString()}  ·  Total: ${total}  |  Resolved/Closed: ${resolved}  |  Pending: ${pending}  |  Overdue: ${overdue}  |  Critical: ${critical}`,
    40,
    60,
  );

  autoTable(doc, {
    startY: 78,
    head: [[
      'Complaint ID',
      'Title',
      'Category',
      'Priority',
      'Status',
      'Location',
      'Assigned Staff',
      'SLA',
      'Rating',
    ]],
    body: filtered.map((c) => [
      c.complaintNumber,
      c.title.slice(0, 42),
      c.category,
      c.priority,
      c.status.replace('_', ' '),
      `${c.hostelBlock.split(' ')[0]} / ${c.roomNumber}`,
      c.assignedStaffName || 'Unassigned',
      isComplaintOverdue(c) ? `OVERDUE (${c.slaHours}h)` : `${c.slaHours}h`,
      c.rating ? `${c.rating}/5` : '-',
    ]),
    styles: { fontSize: 8.5, cellPadding: 5 },
    headStyles: { fillColor: [30, 58, 138], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  doc.save(`hostel-complaints-${period.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.pdf`);
}
