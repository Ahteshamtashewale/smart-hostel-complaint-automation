import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Download, FileText, Sparkles } from 'lucide-react';
import { AIAnalyticsInsight, Complaint, StaffDirectoryEntry } from '../types/hostel.ts';
import { detectRecurringComplaints, isComplaintOverdue } from '../lib/domain.ts';
import {
  downloadComplaintsCsvReport,
  downloadComplaintsPdfReport,
  ReportPeriod,
} from '../lib/reportExport.ts';
import { PriorityLabel } from './StatusMeta.tsx';

interface Props {
  complaints: Complaint[];
  staffRoster: StaffDirectoryEntry[];
}

const PRIORITY_COLORS: Record<string, string> = {
  CRITICAL: '#dc2626',
  HIGH: '#d97706',
  MEDIUM: '#2563eb',
  LOW: '#64748b',
};

export function AnalyticsView({ complaints, staffRoster }: Props) {
  const [period, setPeriod] = useState<ReportPeriod>('MONTHLY');
  const [aiInsights, setAiInsights] = useState<AIAnalyticsInsight | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const metrics = useMemo(() => {
    const total = complaints.length;
    const closedOrResolved = complaints.filter((c) =>
      ['RESOLVED', 'STUDENT_CONFIRMATION', 'CLOSED'].includes(c.status),
    );
    const open = total - closedOrResolved.length;
    const overdue = complaints.filter((c) => isComplaintOverdue(c)).length;
    const critical = complaints.filter((c) => c.priority === 'CRITICAL').length;

    let resSum = 0;
    let resCount = 0;
    for (const c of complaints) {
      if (c.createdAtMs && c.resolvedAtMs && c.resolvedAtMs > c.createdAtMs) {
        resSum += (c.resolvedAtMs - c.createdAtMs) / 3600000;
        resCount += 1;
      }
    }
    const avgResolutionHours = resCount > 0 ? (resSum / resCount).toFixed(1) : '—';

    const byCategoryMap = new Map<string, number>();
    const byBlockMap = new Map<string, number>();
    const byPriorityMap = new Map<string, number>([
      ['CRITICAL', 0],
      ['HIGH', 0],
      ['MEDIUM', 0],
      ['LOW', 0],
    ]);
    const byStatusMap = new Map<string, number>();

    for (const c of complaints) {
      byCategoryMap.set(c.category, (byCategoryMap.get(c.category) || 0) + 1);
      const shortBlock = c.hostelBlock.split('(')[0].trim();
      byBlockMap.set(shortBlock, (byBlockMap.get(shortBlock) || 0) + 1);
      byPriorityMap.set(c.priority, (byPriorityMap.get(c.priority) || 0) + 1);
      byStatusMap.set(c.status, (byStatusMap.get(c.status) || 0) + 1);
    }

    const byCategory = Array.from(byCategoryMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    const byBlock = Array.from(byBlockMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    const byPriority = Array.from(byPriorityMap.entries()).map(([name, count]) => ({ name, count }));

    const staffPerf = staffRoster.map((s) => {
      const assigned = complaints.filter((c) => c.assignedStaffName === s.name);
      const resolved = assigned.filter((c) =>
        ['RESOLVED', 'STUDENT_CONFIRMATION', 'CLOSED'].includes(c.status),
      );
      const ratings = assigned.map((c) => c.rating).filter((r): r is number => typeof r === 'number');
      const avgRating = ratings.length > 0 ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1) : '—';
      return {
        name: s.name,
        department: s.department,
        total: assigned.length,
        resolved: resolved.length,
        open: assigned.length - resolved.length,
        avgRating,
      };
    });

    const recurring = detectRecurringComplaints(complaints, 2);

    return {
      total,
      open,
      resolved: closedOrResolved.length,
      overdue,
      critical,
      avgResolutionHours,
      byCategory,
      byBlock,
      byPriority,
      byStatus: Array.from(byStatusMap.entries()).map(([name, count]) => ({
        name: name.replace('_', ' '),
        count,
      })),
      staffPerf,
      recurring,
    };
  }, [complaints, staffRoster]);

  const runAiAnalysis = async () => {
    setAiError(null);
    setLoadingAi(true);
    try {
      const resp = await fetch('/api/ai/analytics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          complaints: complaints.map((c) => ({
            complaintNumber: c.complaintNumber,
            category: c.category,
            priority: c.priority,
            status: c.status,
            hostelBlock: c.hostelBlock,
            roomNumber: c.roomNumber,
            assignedStaffName: c.assignedStaffName,
            assignedDepartment: c.assignedDepartment,
            slaDeadlineMs: c.slaDeadlineMs,
            createdAtMs: c.createdAtMs,
            resolvedAtMs: c.resolvedAtMs,
          })),
          staff: staffRoster.map((s) => ({ name: s.name, department: s.department })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'AI analytics failed.');
      setAiInsights(data.insights);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to generate AI insights.');
    } finally {
      setLoadingAi(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Report Export Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Hostel Operations Analytics &amp; Reports</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Live maintenance volume, SLA compliance, recurring room detection, and preventive maintenance intelligence.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as ReportPeriod)}
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md"
            aria-label="Report period"
          >
            <option value="DAILY">Daily (24h)</option>
            <option value="WEEKLY">Weekly (7d)</option>
            <option value="MONTHLY">Monthly (30d)</option>
            <option value="ALL">All Time</option>
          </select>
          <button
            type="button"
            onClick={() => downloadComplaintsCsvReport(complaints, period)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => downloadComplaintsPdfReport(complaints, period)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-md cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            Export PDF
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          { label: 'Total Complaints', value: metrics.total, tone: 'text-slate-900' },
          { label: 'Open Queue', value: metrics.open, tone: 'text-blue-800' },
          { label: 'Resolved / Closed', value: metrics.resolved, tone: 'text-emerald-700' },
          { label: 'Overdue SLA', value: metrics.overdue, tone: metrics.overdue > 0 ? 'text-red-700' : 'text-slate-900' },
          { label: 'Critical Priority', value: metrics.critical, tone: metrics.critical > 0 ? 'text-red-700' : 'text-slate-900' },
          { label: 'Avg Resolution', value: metrics.avgResolutionHours === '—' ? '—' : `${metrics.avgResolutionHours}h`, tone: 'text-slate-900' },
        ].map((kpi) => (
          <div key={kpi.label} className="bg-white border border-slate-200 rounded-lg p-4">
            <div className="text-xs text-slate-500">{kpi.label}</div>
            <div className={`text-2xl font-bold font-mono tabular-nums mt-1.5 ${kpi.tone}`}>
              {kpi.value}
            </div>
          </div>
        ))}
      </div>

      {/* Recurring Complaint Detection Banner */}
      {metrics.recurring.length > 0 && (
        <div className="bg-white border border-amber-300 rounded-lg p-5">
          <div className="flex items-center gap-2 text-amber-900 mb-3">
            <AlertTriangle className="w-4 h-4 text-amber-700" />
            <h3 className="text-sm font-bold">Recurring Complaint Detection ({metrics.recurring.length} active hotspots)</h3>
          </div>
          <div className="divide-y divide-slate-100">
            {metrics.recurring.map((r) => (
              <div key={`${r.hostelBlock}-${r.roomNumber}-${r.category}`} className="py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-900">
                    {r.hostelBlock} · Room {r.roomNumber} · {r.category}
                  </span>
                  <span className="font-mono text-amber-800 font-semibold tabular-nums">
                    {r.occurrences} reports ({r.complaintNumbers.join(', ')})
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">{r.recommendation}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* AI Preventive Maintenance Intelligence */}
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div>
            <h3 className="text-base font-bold text-slate-900">AI Preventive Maintenance Analytics</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Analyze historical hostel complaints with Gemini AI to uncover recurring room/block failures and workload bottlenecks.
            </p>
          </div>
          <button
            type="button"
            onClick={runAiAnalysis}
            disabled={loadingAi || complaints.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-md cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {loadingAi ? 'Analyzing Hostel Data...' : 'Run AI Maintenance Analysis'}
          </button>
        </div>

        {aiError && (
          <div className="mt-4 p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
            {aiError}
          </div>
        )}

        {aiInsights ? (
          <div className="mt-5 space-y-5">
            <div>
              <h4 className="text-sm font-bold text-slate-900">{aiInsights.headline}</h4>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">{aiInsights.summary}</p>
            </div>

            {aiInsights.hotspots.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {aiInsights.hotspots.map((h, i) => (
                  <div key={i} className="p-4 bg-slate-50 border border-slate-200 rounded-md">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-xs font-semibold text-slate-900">
                        {h.location} · {h.category} ({h.count})
                      </span>
                      <PriorityLabel priority={h.riskLevel} />
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">{h.recommendation}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-3 border-t border-slate-100">
              <div>
                <h5 className="text-xs font-semibold text-slate-800 mb-2">Recommended Preventive Maintenance</h5>
                <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
                  {aiInsights.preventiveActions.map((act, idx) => (
                    <li key={idx}>{act}</li>
                  ))}
                </ul>
              </div>
              <div>
                <h5 className="text-xs font-semibold text-slate-800 mb-2">Staff Workload Advisory</h5>
                <p className="text-xs text-slate-600 leading-relaxed">{aiInsights.workloadAdvisory}</p>
              </div>
            </div>
          </div>
        ) : (
          <p className="mt-4 text-xs text-slate-500">
            Click &ldquo;Run AI Maintenance Analysis&rdquo; to generate block-level trend diagnostics and preventive maintenance actions.
          </p>
        )}
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-4">Complaints by Category</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.byCategory} layout="vertical" margin={{ left: 24, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip />
                <Bar dataKey="count" fill="#1e3a8a" radius={[0, 3, 3, 0]} barSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-4">Complaints by Priority</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.byPriority} margin={{ left: 0, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Bar dataKey="count" radius={[3, 3, 0, 0]} barSize={36}>
                  {metrics.byPriority.map((entry) => (
                    <Cell key={entry.name} fill={PRIORITY_COLORS[entry.name] || '#2563eb'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-4">Complaints by Hostel Block</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.byBlock} margin={{ left: 0, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip />
                <Bar dataKey="count" fill="#2563eb" radius={[3, 3, 0, 0]} barSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Staff Performance Table */}
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-bold text-slate-900 mb-4">Staff Performance &amp; Workload</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-semibold">Staff Member</th>
                  <th className="py-2 px-2 font-semibold">Department</th>
                  <th className="py-2 px-2 text-right font-semibold">Open</th>
                  <th className="py-2 px-2 text-right font-semibold">Resolved</th>
                  <th className="py-2 pl-2 text-right font-semibold">Rating</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {metrics.staffPerf.map((s) => (
                  <tr key={s.name}>
                    <td className="py-2.5 pr-3 font-medium text-slate-900">{s.name}</td>
                    <td className="py-2.5 px-2 text-slate-600">{s.department}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-slate-800">{s.open}</td>
                    <td className="py-2.5 px-2 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                      {s.resolved}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono tabular-nums text-slate-700">{s.avgRating}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
