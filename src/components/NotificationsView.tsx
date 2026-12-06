import React from 'react';
import { Bell, Check } from 'lucide-react';
import { AppNotification } from '../types/hostel.ts';
import { formatDateTime } from './StatusMeta.tsx';

interface Props {
  notifications: AppNotification[];
  onMarkRead: (id: string) => Promise<void>;
  onOpenComplaint: (complaintId: string) => void;
}

const SEVERITY_TEXT: Record<AppNotification['severity'], string> = {
  CRITICAL: 'text-red-700 font-semibold',
  WARNING: 'text-amber-700 font-semibold',
  SUCCESS: 'text-emerald-700 font-semibold',
  INFO: 'text-blue-700 font-medium',
};

export function NotificationsView({ notifications, onMarkRead, onOpenComplaint }: Props) {
  return (
    <div className="max-w-4xl mx-auto bg-white border border-slate-200 rounded-lg overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-slate-700" />
          <h2 className="text-base font-bold text-slate-900">Notifications ({notifications.length})</h2>
        </div>
        <span className="text-xs text-slate-500">In-App · Telegram · Email Audit</span>
      </div>

      {notifications.length === 0 ? (
        <div className="p-12 text-center text-xs text-slate-500">
          You are all caught up. Automated updates for your hostel complaints will appear here.
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4 ${
                n.read ? 'bg-white' : 'bg-blue-50/35'
              }`}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={SEVERITY_TEXT[n.severity]}>{n.severity}</span>
                  <span className="text-slate-300">·</span>
                  <span className="font-mono text-blue-900 font-semibold">{n.complaintNumber}</span>
                  <span className="text-slate-300">·</span>
                  <span className="font-mono text-slate-500">{n.channel}</span>
                  <span className="text-slate-300">·</span>
                  <span className="font-mono text-slate-400 tabular-nums">{formatDateTime(n.createdAtMs)}</span>
                </div>
                <h3 className="text-sm font-semibold text-slate-900">{n.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{n.message}</p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onOpenComplaint(n.complaintId)}
                  className="px-3 py-1.5 text-xs font-semibold text-blue-900 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                >
                  Open Ticket
                </button>
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => onMarkRead(n.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer whitespace-nowrap"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
