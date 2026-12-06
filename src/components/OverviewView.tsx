import React, { useMemo } from 'react';
import { AlertTriangle, ArrowRight, Database, Plus } from 'lucide-react';
import { Complaint, UserRole } from '../types/hostel.ts';
import { detectRecurringComplaints, formatSlaCountdown, isComplaintOverdue } from '../lib/domain.ts';
import { formatShortDate, PriorityLabel, StatusLabel } from './StatusMeta.tsx';

interface Props {
  role: UserRole;
  isActualAdmin: boolean;
  seeded: boolean;
  seeding: boolean;
  complaints: Complaint[];
  onSeedDemo: () => Promise<void>;
  onSelectComplaint: (id: string) => void;
  onNewComplaint: () => void;
  onGoToComplaints: (filter?: 'ALL' | 'OPEN' | 'OVERDUE' | 'CRITICAL' | 'RESOLVED') => void;
  onGoToAnalytics: () => void;
}

export function OverviewView({
  role,
  isActualAdmin,
  seeded,
  seeding,
  complaints,
  onSeedDemo,
  onSelectComplaint,
  onNewComplaint,
  onGoToComplaints,
  onGoToAnalytics,
}: Props) {
  const stats = useMemo(() => {
    const total = complaints.length;
    const pending = complaints.filter((c) => ['SUBMITTED', 'AI_ANALYZING', 'ASSIGNED', 'REOPENED'].includes(c.status)).length;
    const inProgress = complaints.filter((c) => c.status === 'IN_PROGRESS').length;
    const resolved = complaints.filter((c) => ['RESOLVED', 'STUDENT_CONFIRMATION'].includes(c.status)).length;
    const closed = complaints.filter((c) => c.status === 'CLOSED').length;
    const overdue = complaints.filter((c) => isComplaintOverdue(c)).length;
    const critical = complaints.filter((c) => c.priority === 'CRITICAL' && c.status !== 'CLOSED').length;
    return { total, pending, inProgress, resolved, closed, overdue, critical };
  }, [complaints]);

  const urgentQueue = useMemo(() => {
    const priorityRank = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
    return [...complaints]
      .filter((c) => c.status !== 'CLOSED')
      .sort((a, b) => {
        const aOver = isComplaintOverdue(a) ? 0 : 1;
        const bOver = isComplaintOverdue(b) ? 0 : 1;
        if (aOver !== bOver) return aOver - bOver;
        return priorityRank[a.priority] - priorityRank[b.priority];
      })
      .slice(0, 6);
  }, [complaints]);

  const recurringAlerts = useMemo(() => detectRecurringComplaints(complaints, 2), [complaints]);

  return (
    <div className="space-y-6">
      {/* One-time Admin Demo Dataset Callout when empty */}
      {isActualAdmin && !seeded && complaints.length === 0 && (
        <div className="bg-white border border-blue-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Database className="w-5 h-5 text-blue-800 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-bold text-slate-900">Initialize Campus Hostel Data</h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Load the 12 default complaint categories, 4 hostel blocks, 8 maintenance technicians, and 6 realistic sample complaints (including Critical SLA &amp; Recurring WiFi cases).
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={seeding}
            onClick={onSeedDemo}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-60 rounded-md cursor-pointer whitespace-nowrap"
          >
            {seeding ? 'Initializing Campus Data...' : 'Load Sample Hostel Dataset'}
          </button>
        </div>
      )}

      {/* Role-Specific Summary KPIs */}
      {role === 'STUDENT' ? (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
          {[
            { label: 'Total Complaints', value: stats.total, tone: 'text-slate-900' },
            { label: 'Pending', value: stats.pending, tone: 'text-blue-800' },
            { label: 'In Progress', value: stats.inProgress, tone: 'text-amber-700' },
            { label: 'Resolved', value: stats.resolved, tone: 'text-teal-700' },
            { label: 'Closed', value: stats.closed, tone: 'text-emerald-700' },
          ].map((k) => (
            <div key={k.label} className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">{k.label}</div>
              <div className={`text-2xl font-bold font-mono tabular-nums mt-1.5 ${k.tone}`}>{k.value}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {[
            { label: 'Total Complaints', value: stats.total, tone: 'text-slate-900', filter: 'ALL' as const },
            { label: 'Open / Active', value: stats.pending + stats.inProgress, tone: 'text-blue-800', filter: 'OPEN' as const },
            { label: 'Overdue SLA', value: stats.overdue, tone: stats.overdue > 0 ? 'text-red-700' : 'text-slate-900', filter: 'OVERDUE' as const },
            { label: 'Emergency Critical', value: stats.critical, tone: stats.critical > 0 ? 'text-red-700' : 'text-slate-900', filter: 'CRITICAL' as const },
            { label: 'Resolved / Closed', value: stats.resolved + stats.closed, tone: 'text-emerald-700', filter: 'RESOLVED' as const },
          ].map((k) => (
            <button
              key={k.label}
              type="button"
              onClick={() => onGoToComplaints(k.filter)}
              className="text-left bg-white border border-slate-200 hover:border-blue-300 rounded-lg p-4 transition-colors cursor-pointer"
            >
              <div className="text-xs text-slate-500">{k.label}</div>
              <div className={`text-2xl font-bold font-mono tabular-nums mt-1.5 ${k.tone}`}>{k.value}</div>
            </button>
          ))}
        </div>
      )}

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {role === 'STUDENT'
                  ? 'Recent Complaints'
                  : role === 'STAFF'
                    ? 'Priority Maintenance Queue'
                    : 'Active Hostel Complaints'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {role === 'STUDENT'
                  ? 'Track AI classification, assigned technician, and resolution status.'
                  : 'Ordered by SLA breach risk and priority severity.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onGoToComplaints('ALL')}
              className="text-xs font-semibold text-blue-800 hover:text-blue-950 whitespace-nowrap cursor-pointer"
            >
              View All
            </button>
          </div>

          {complaints.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-slate-800">No complaints recorded yet</p>
              <p className="text-xs text-slate-500 mt-1 mb-5">
                Submit a hostel maintenance complaint to experience automated AI classification and routing.
              </p>
              <button
                type="button"
                onClick={onNewComplaint}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-md cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Submit Complaint
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {(role === 'STUDENT' ? complaints.slice(0, 6) : urgentQueue).map((c) => {
                const sla = formatSlaCountdown(c);
                return (
                  <div
                    key={c.id}
                    className="p-5 hover:bg-slate-50/80 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-mono font-semibold text-blue-900 tabular-nums">
                          {c.complaintNumber}
                        </span>
                        <span>·</span>
                        <span>{c.category}</span>
                        <span>·</span>
                        <PriorityLabel priority={c.priority} />
                        <span>·</span>
                        <StatusLabel status={c.status} />
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 truncate">{c.title}</h3>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                        <span>
                          {c.hostelBlock.split('(')[0].trim()} · Room{' '}
                          <span className="font-mono text-slate-700">{c.roomNumber}</span>
                        </span>
                        <span>
                          Assigned: <strong className="font-medium text-slate-700">{c.assignedStaffName || 'Warden Queue'}</strong>
                        </span>
                        <span className="font-mono tabular-nums">Submitted {formatShortDate(c.createdAtMs)}</span>
                        <span
                          className={`font-mono tabular-nums ${
                            sla.breached ? 'text-red-700 font-semibold' : sla.urgent ? 'text-amber-700' : ''
                          }`}
                        >
                          {sla.label}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectComplaint(c.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-md whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
                    >
                      View Details
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Side Alerts & Actions */}
        <div className="lg:col-span-4 space-y-5">
          {stats.resolved > 0 && role === 'STUDENT' && (
            <div className="bg-white border border-emerald-300 rounded-lg p-5">
              <h3 className="text-sm font-bold text-slate-900">Action Needed: Confirm Resolution</h3>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                You have <strong className="font-mono">{stats.resolved}</strong> resolved complaint awaiting your verification. Confirm and rate to close it, or reopen if the issue remains.
              </p>
              <button
                type="button"
                onClick={() => onGoToComplaints('RESOLVED')}
                className="mt-3 text-xs font-semibold text-emerald-800 hover:underline cursor-pointer"
              >
                Review Resolved Complaints →
              </button>
            </div>
          )}

          {recurringAlerts.length > 0 && (
            <div className="bg-white border border-amber-300 rounded-lg p-5">
              <div className="flex items-center gap-2 text-amber-900 mb-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                <h3 className="text-sm font-bold">Recurring Room Alerts</h3>
              </div>
              <div className="space-y-3">
                {recurringAlerts.slice(0, 3).map((alert) => (
                  <div key={`${alert.hostelBlock}-${alert.roomNumber}-${alert.category}`} className="text-xs">
                    <div className="font-semibold text-slate-900">
                      {alert.hostelBlock.split('(')[0].trim()} · Room {alert.roomNumber} ({alert.category})
                    </div>
                    <p className="text-slate-600 mt-0.5 leading-relaxed">
                      {alert.occurrences} reports logged. Consider infrastructure inspection.
                    </p>
                  </div>
                ))}
              </div>
              {role === 'ADMIN' && (
                <button
                  type="button"
                  onClick={onGoToAnalytics}
                  className="mt-4 text-xs font-semibold text-blue-800 hover:underline cursor-pointer"
                >
                  Open AI Analytics &amp; Reports →
                </button>
              )}
            </div>
          )}

          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <h3 className="text-sm font-bold text-slate-900 mb-2">Automated Workflow Guarantees</h3>
            <ul className="space-y-2 text-xs text-slate-600 leading-relaxed">
              <li>Every complaint receives a unique <span className="font-mono text-slate-800">HST-YYYY-NNNNN</span> ID.</li>
              <li>Gemini AI classifies category, priority, and responsible department automatically.</li>
              <li>SLA timers enforce 2h Critical, 12h High, 24h Medium, and 48h Low deadlines.</li>
              <li>Tickets remain open until student confirmation or admin review.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
