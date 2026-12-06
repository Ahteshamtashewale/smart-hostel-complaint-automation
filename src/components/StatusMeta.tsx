import React, { useState } from 'react';
import { ImageOff } from 'lucide-react';
import { ComplaintPriority, ComplaintStatus } from '../types/hostel.ts';

export const PRIORITY_STYLE: Record<
  ComplaintPriority,
  { text: string; bar: string; label: string; sla: string }
> = {
  CRITICAL: {
    text: 'text-red-700 font-semibold',
    bar: 'bg-red-600',
    label: 'Critical',
    sla: '2h SLA',
  },
  HIGH: {
    text: 'text-amber-700 font-semibold',
    bar: 'bg-amber-600',
    label: 'High',
    sla: '12h SLA',
  },
  MEDIUM: {
    text: 'text-blue-700 font-medium',
    bar: 'bg-blue-600',
    label: 'Medium',
    sla: '24h SLA',
  },
  LOW: {
    text: 'text-slate-600 font-medium',
    bar: 'bg-slate-500',
    label: 'Low',
    sla: '48h SLA',
  },
};

export const STATUS_LABEL: Record<ComplaintStatus, { text: string; label: string }> = {
  SUBMITTED: { text: 'text-slate-700', label: 'Submitted' },
  AI_ANALYZING: { text: 'text-indigo-700', label: 'AI Analyzing' },
  ASSIGNED: { text: 'text-blue-700', label: 'Assigned' },
  IN_PROGRESS: { text: 'text-amber-700', label: 'In Progress' },
  RESOLVED: { text: 'text-emerald-700', label: 'Resolved' },
  STUDENT_CONFIRMATION: { text: 'text-teal-700', label: 'Awaiting Confirmation' },
  CLOSED: { text: 'text-slate-500', label: 'Closed' },
  REOPENED: { text: 'text-red-700', label: 'Reopened' },
};

export function PriorityLabel({ priority }: { priority: ComplaintPriority }) {
  const cfg = PRIORITY_STYLE[priority] ?? PRIORITY_STYLE.MEDIUM;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-mono tracking-tight whitespace-nowrap ${cfg.text}`}>
      <span className={`w-1.5 h-3 rounded-xs shrink-0 ${cfg.bar}`} aria-hidden="true" />
      {cfg.label}
    </span>
  );
}

export function StatusLabel({ status }: { status: ComplaintStatus }) {
  const cfg = STATUS_LABEL[status] ?? STATUS_LABEL.SUBMITTED;
  return (
    <span className={`text-xs font-medium whitespace-nowrap ${cfg.text}`}>
      {cfg.label}
    </span>
  );
}

export function ResilientImage({
  src,
  alt,
  className = 'w-full h-48 object-cover rounded-md',
}: {
  src?: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`bg-slate-100 border border-slate-200 rounded-md flex flex-col items-center justify-center text-slate-500 gap-2 p-6 ${className}`}
      >
        <ImageOff className="w-5 h-5 text-slate-400" />
        <span className="text-xs text-center">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function formatShortDate(ms?: number): string {
  if (!ms) return '—';
  return new Date(ms).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(ms?: number): string {
  if (!ms) return '—';
  return new Date(ms).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}
