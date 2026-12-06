import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Search } from 'lucide-react';
import {
  Complaint,
  ComplaintCategory,
  ComplaintPriority,
  ComplaintStatus,
  HostelBlock,
} from '../types/hostel.ts';
import { formatSlaCountdown, isComplaintOverdue } from '../lib/domain.ts';
import { formatShortDate, PriorityLabel, StatusLabel } from './StatusMeta.tsx';

interface Props {
  complaints: Complaint[];
  categories: ComplaintCategory[];
  blocks: HostelBlock[];
  onSelect: (complaintId: string) => void;
  onNewComplaint: () => void;
  initialQuickFilter?: 'ALL' | 'OPEN' | 'OVERDUE' | 'CRITICAL' | 'RESOLVED';
}

const PAGE_SIZE = 10;

export function ComplaintsListView({
  complaints,
  categories,
  blocks,
  onSelect,
  onNewComplaint,
  initialQuickFilter = 'ALL',
}: Props) {
  const [search, setSearch] = useState('');
  const [quickFilter, setQuickFilter] = useState<'ALL' | 'OPEN' | 'OVERDUE' | 'CRITICAL' | 'RESOLVED'>(
    initialQuickFilter,
  );
  const [categoryFilter, setCategoryFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<ComplaintPriority | ''>('');
  const [blockFilter, setBlockFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<ComplaintStatus | ''>('');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return complaints.filter((c) => {
      if (quickFilter === 'OPEN' && ['RESOLVED', 'STUDENT_CONFIRMATION', 'CLOSED'].includes(c.status)) return false;
      if (quickFilter === 'OVERDUE' && !isComplaintOverdue(c)) return false;
      if (quickFilter === 'CRITICAL' && c.priority !== 'CRITICAL') return false;
      if (quickFilter === 'RESOLVED' && !['RESOLVED', 'STUDENT_CONFIRMATION', 'CLOSED'].includes(c.status)) return false;

      if (categoryFilter && c.category !== categoryFilter) return false;
      if (priorityFilter && c.priority !== priorityFilter) return false;
      if (blockFilter && c.hostelBlock !== blockFilter) return false;
      if (statusFilter && c.status !== statusFilter) return false;

      if (q) {
        const hay = `${c.complaintNumber} ${c.title} ${c.category} ${c.hostelBlock} ${c.roomNumber} ${c.studentName} ${c.assignedStaffName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [complaints, search, quickFilter, categoryFilter, priorityFilter, blockFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Segmented Quick Filter */}
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-md overflow-x-auto">
            {(
              [
                ['ALL', 'All'],
                ['OPEN', 'Open'],
                ['OVERDUE', 'Overdue'],
                ['CRITICAL', 'Emergency'],
                ['RESOLVED', 'Resolved / Closed'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setQuickFilter(key);
                  setPage(1);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  quickFilter === key
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search ID, room, title, staff..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 border-t border-slate-100">
          <select
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPage(1);
            }}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
            aria-label="Filter by category"
          >
            <option value="">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => {
              setPriorityFilter(e.target.value as ComplaintPriority | '');
              setPage(1);
            }}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
            aria-label="Filter by priority"
          >
            <option value="">All Priorities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>

          <select
            value={blockFilter}
            onChange={(e) => {
              setBlockFilter(e.target.value);
              setPage(1);
            }}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
            aria-label="Filter by hostel block"
          >
            <option value="">All Blocks</option>
            {blocks.map((b) => (
              <option key={b.id} value={b.name}>
                {b.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as ComplaintStatus | '');
              setPage(1);
            }}
            className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
            aria-label="Filter by status"
          >
            <option value="">All Statuses</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="ASSIGNED">Assigned</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="STUDENT_CONFIRMATION">Awaiting Confirmation</option>
            <option value="RESOLVED">Resolved</option>
            <option value="REOPENED">Reopened</option>
            <option value="CLOSED">Closed</option>
          </select>
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {pageItems.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-sm font-medium text-slate-800 mb-1">No complaints match your current filters</p>
            <p className="text-xs text-slate-500 mb-5">
              Adjust your filter criteria or file a new hostel maintenance complaint.
            </p>
            <button
              type="button"
              onClick={onNewComplaint}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-md cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Submit First Complaint
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4 whitespace-nowrap">Complaint ID</th>
                  <th className="py-3 px-4">Issue &amp; Location</th>
                  <th className="py-3 px-4 whitespace-nowrap">Category</th>
                  <th className="py-3 px-4 whitespace-nowrap">Priority</th>
                  <th className="py-3 px-4 whitespace-nowrap">Status</th>
                  <th className="py-3 px-4 whitespace-nowrap">Assigned To</th>
                  <th className="py-3 px-4 whitespace-nowrap">SLA</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {pageItems.map((c) => {
                  const sla = formatSlaCountdown(c);
                  return (
                    <tr
                      key={c.id}
                      onClick={() => onSelect(c.id)}
                      className="hover:bg-slate-50/90 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-blue-900 whitespace-nowrap tabular-nums">
                        {c.complaintNumber}
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <div className="font-medium text-slate-900 truncate">{c.title}</div>
                        <div className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
                          <span>{c.hostelBlock.split('(')[0].trim()}</span>
                          <span>·</span>
                          <span className="font-mono">Room {c.roomNumber}</span>
                          {c.isRecurring && (
                            <>
                              <span>·</span>
                              <span className="text-amber-700 font-medium">Recurring</span>
                            </>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">{c.category}</td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <PriorityLabel priority={c.priority} />
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusLabel status={c.status} />
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                        {c.assignedStaffName || 'Warden Queue'}
                      </td>
                      <td
                        className={`py-3 px-4 text-xs font-mono whitespace-nowrap tabular-nums ${
                          sla.breached ? 'text-red-700 font-semibold' : sla.urgent ? 'text-amber-700' : 'text-slate-600'
                        }`}
                      >
                        {sla.label}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 text-right font-mono whitespace-nowrap tabular-nums">
                        {formatShortDate(c.createdAtMs)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {filtered.length > PAGE_SIZE && (
          <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <span className="tabular-nums">
              Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filtered.length)} of{' '}
              {filtered.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <span className="font-mono tabular-nums">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
