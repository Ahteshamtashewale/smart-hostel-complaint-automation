import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, Sparkles, Upload, X } from 'lucide-react';
import {
  AIClassificationResult,
  Complaint,
  ComplaintCategory,
  HostelBlock,
  StaffDirectoryEntry,
  UserProfile,
} from '../types/hostel.ts';
import { createComplaintWithAutomation } from '../lib/firestoreService.ts';
import { PriorityLabel, ResilientImage } from './StatusMeta.tsx';

interface Props {
  profile: UserProfile;
  categories: ComplaintCategory[];
  blocks: HostelBlock[];
  staffRoster: StaffDirectoryEntry[];
  existingComplaints: Complaint[];
  onCreated: (complaint: Complaint) => void;
  onViewComplaint: (complaintId: string) => void;
}

export function SubmitComplaintView({
  profile,
  categories,
  blocks,
  staffRoster,
  existingComplaints,
  onCreated,
  onViewComplaint,
}: Props) {
  const [studentName, setStudentName] = useState(profile.displayName || '');
  const [studentId, setStudentId] = useState(profile.studentId || 'CS2026041');
  const [hostelBlock, setHostelBlock] = useState(profile.hostelBlock || blocks[0]?.name || 'A Block (North Wing)');
  const [roomNumber, setRoomNumber] = useState(profile.roomNumber || '204');
  const [preferredCategory, setPreferredCategory] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [result, setResult] = useState<{
    complaint: Complaint;
    aiResult: AIClassificationResult;
    telegramPreview: string;
  } | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please upload a JPEG, PNG, or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Image exceeds the 5 MB maximum upload limit.');
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('image', file);
      const resp = await fetch('/api/uploads', { method: 'POST', body: formData });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Image upload failed.');
      setAttachmentUrl(data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload image.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (title.trim().length < 3) {
      setError('Please enter a clear complaint title (at least 3 characters).');
      return;
    }
    if (description.trim().length < 10) {
      setError('Please describe the issue in at least 10 characters so AI can classify it accurately.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createComplaintWithAutomation({
        profile,
        studentName,
        studentId,
        hostelBlock,
        roomNumber,
        preferredCategory: preferredCategory || undefined,
        title,
        description,
        attachmentUrl: attachmentUrl || undefined,
        existingComplaints,
        staffRoster,
        availableCategories: categories.map((c) => c.name),
      });

      onCreated(created.complaint);
      setResult({
        complaint: created.complaint,
        aiResult: created.aiResult,
        telegramPreview: created.dispatchSummary.telegramPreview,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit complaint.');
    } finally {
      setSubmitting(false);
    }
  };

  const applyExample = (ex: { title: string; description: string; block?: string; room?: string }) => {
    setTitle(ex.title);
    setDescription(ex.description);
    if (ex.block) setHostelBlock(ex.block);
    if (ex.room) setRoomNumber(ex.room);
    setPreferredCategory('');
  };

  if (result) {
    return (
      <div className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-lg p-8">
        <div className="flex items-start gap-4 pb-6 border-b border-slate-200">
          <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-xl font-bold text-slate-900">Complaint submitted successfully.</h2>
            <p className="text-sm text-slate-600 mt-1">
              Your issue has been logged, classified by AI, assigned to maintenance staff, and dispatched through the automation pipeline.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 py-6 border-b border-slate-200">
          <div>
            <div className="text-xs text-slate-500 mb-1">Complaint ID</div>
            <div className="text-lg font-mono font-semibold text-blue-900 tabular-nums">
              {result.complaint.complaintNumber}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 mb-1">AI Category &amp; Priority</div>
            <div className="flex items-center gap-2.5 text-sm font-medium text-slate-900">
              <span>{result.aiResult.category}</span>
              <span className="text-slate-300">·</span>
              <PriorityLabel priority={result.aiResult.priority} />
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 mb-1">Assigned Staff &amp; SLA</div>
            <div className="text-sm font-medium text-slate-900">
              {result.complaint.assignedStaffName || 'Warden Escalation'}
            </div>
            <div className="text-xs text-slate-500 font-mono tabular-nums">
              {result.complaint.assignedDepartment} · {result.complaint.slaHours}h SLA
            </div>
          </div>
        </div>

        <div className="py-6 border-b border-slate-200 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">AI Classification Analysis</h3>
          <p className="text-sm text-slate-700 leading-relaxed">{result.aiResult.reason}</p>
          <p className="text-xs text-slate-600">
            <span className="font-medium text-slate-800">Suggested Technician Action:</span>{' '}
            {result.aiResult.suggested_action}
          </p>
          {result.complaint.isRecurring && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-900">
              Recurring Issue Detected: Room {result.complaint.roomNumber} in {result.complaint.hostelBlock} has prior {result.complaint.category} reports. Flagged for infrastructure review.
            </div>
          )}
        </div>

        {result.telegramPreview && (
          <div className="py-6 border-b border-slate-200">
            <div className="text-xs font-medium text-slate-500 mb-2">Automated Alert Payload (Telegram / Email / n8n)</div>
            <pre className="p-4 bg-slate-900 text-slate-100 rounded-md text-xs font-mono whitespace-pre-wrap leading-relaxed">
              {result.telegramPreview}
            </pre>
          </div>
        )}

        <div className="pt-6 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setResult(null);
              setTitle('');
              setDescription('');
              setPreferredCategory('');
              setAttachmentUrl('');
            }}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Submit Another Complaint
          </button>
          <button
            type="button"
            onClick={() => onViewComplaint(result.complaint.id)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-800 rounded-md transition-colors cursor-pointer"
          >
            Track Complaint Lifecycle
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-6"
      >
        <div className="border-b border-slate-200 pb-4">
          <h2 className="text-lg font-bold text-slate-900">Submit Hostel Complaint</h2>
          <p className="text-sm text-slate-600 mt-1">
            Describe your hostel issue below. Category selection is optional—AI automatically classifies priority, SLA deadline, and responsible staff.
          </p>
        </div>

        {error && (
          <div className="p-3.5 rounded-md bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="studentName" className="block text-xs font-medium text-slate-700 mb-1.5">
              Student Name
            </label>
            <input
              id="studentName"
              type="text"
              required
              maxLength={120}
              value={studentName}
              onChange={(e) => setStudentName(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>
          <div>
            <label htmlFor="studentId" className="block text-xs font-medium text-slate-700 mb-1.5">
              Student ID / Roll Number
            </label>
            <input
              id="studentId"
              type="text"
              required
              maxLength={40}
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              placeholder="e.g. CS2026041"
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="hostelBlock" className="block text-xs font-medium text-slate-700 mb-1.5">
              Hostel Block
            </label>
            <select
              id="hostelBlock"
              value={hostelBlock}
              onChange={(e) => setHostelBlock(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            >
              {blocks.map((b) => (
                <option key={b.id} value={b.name}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="roomNumber" className="block text-xs font-medium text-slate-700 mb-1.5">
              Room Number
            </label>
            <input
              id="roomNumber"
              type="text"
              required
              maxLength={30}
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value)}
              placeholder="e.g. 204"
              className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
            />
          </div>
        </div>

        <div>
          <label htmlFor="category" className="block text-xs font-medium text-slate-700 mb-1.5">
            Complaint Category <span className="text-slate-400 font-normal">(Optional — AI auto-detects if left blank)</span>
          </label>
          <select
            id="category"
            value={preferredCategory}
            onChange={(e) => setPreferredCategory(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
          >
            <option value="">Auto-detect category with AI</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>
                {c.name} — {c.department}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="title" className="block text-xs font-medium text-slate-700 mb-1.5">
            Complaint Title
          </label>
          <input
            id="title"
            type="text"
            required
            minLength={3}
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Brief summary, e.g. Electrical socket sparking near study desk"
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
          />
        </div>

        <div>
          <label htmlFor="description" className="block text-xs font-medium text-slate-700 mb-1.5">
            Detailed Description
          </label>
          <textarea
            id="description"
            rows={4}
            required
            minLength={10}
            maxLength={2000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Explain what happened, severity, safety risks, and how many students are affected..."
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
          />
        </div>

        <div>
          <span className="block text-xs font-medium text-slate-700 mb-1.5">
            Upload Issue Photo <span className="text-slate-400 font-normal">(JPEG, PNG, WebP · Max 5 MB)</span>
          </span>
          {attachmentUrl ? (
            <div className="relative border border-slate-200 rounded-md overflow-hidden">
              <ResilientImage src={attachmentUrl} alt="Uploaded complaint evidence" className="w-full h-44 object-cover" />
              <button
                type="button"
                onClick={() => setAttachmentUrl('')}
                className="absolute top-2 right-2 p-1.5 bg-slate-900/80 text-white rounded-md hover:bg-slate-900 cursor-pointer"
                aria-label="Remove uploaded image"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <label className="flex items-center justify-center gap-2.5 px-4 py-5 border border-dashed border-slate-300 rounded-md bg-slate-50 hover:bg-slate-100 transition-colors cursor-pointer text-sm text-slate-600">
              <Upload className="w-4 h-4 text-slate-500" />
              <span>{uploading ? 'Uploading photo...' : 'Choose an image file to attach'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                disabled={uploading}
                className="hidden"
              />
            </label>
          )}
        </div>

        <div className="pt-2 flex items-center justify-end gap-3">
          <button
            type="submit"
            disabled={submitting || uploading}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-60 rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <Sparkles className="w-4 h-4" />
            {submitting ? 'Analyzing with AI & Dispatching...' : 'Submit Complaint'}
          </button>
        </div>
      </form>

      {/* Right Column: Quick Test Scenarios & SLA Reference */}
      <div className="lg:col-span-4 space-y-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-1">Test AI Priority Classification</h3>
          <p className="text-xs text-slate-500 mb-4">
            Click a scenario to populate the form and see Gemini AI assign priority and SLA automatically.
          </p>
          <div className="space-y-2.5">
            {[
              {
                label: 'Critical Electrical Hazard',
                title: 'Electrical wire sparking inside wall switchboard',
                description: 'Sparks and smoke odor are coming out of the main wall switchboard beside my bed whenever the fan switch is toggled.',
                block: 'A Block (North Wing)',
                room: '204',
              },
              {
                label: 'High Block-Wide WiFi Outage',
                title: 'Entire hostel block WiFi is completely down',
                description: 'No student on floors 1 through 4 in B Block can connect to campus WiFi for the past 3 hours during exam week.',
                block: 'B Block (East Wing)',
                room: '305',
              },
              {
                label: 'Medium Plumbing Leak',
                title: 'Room bathroom water tap is leaking continuously',
                description: 'The cold water tap in the attached washroom does not shut off tightly and has been leaking steadily since morning.',
                block: 'C Block (West Wing)',
                room: '114',
              },
              {
                label: 'Low Routine Lighting',
                title: 'Tube light is not working above study desk',
                description: 'The LED tube light over my study table stopped turning on today; the ceiling light still works fine.',
                block: 'D Block (PG Residence)',
                room: '410',
              },
            ].map((ex) => (
              <button
                key={ex.label}
                type="button"
                onClick={() => applyExample(ex)}
                className="w-full text-left px-3 py-2.5 border border-slate-200 rounded-md hover:border-blue-400 hover:bg-blue-50/40 transition-colors cursor-pointer"
              >
                <div className="text-xs font-semibold text-slate-800">{ex.label}</div>
                <div className="text-xs text-slate-500 truncate mt-0.5">{ex.title}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Automatic SLA Deadlines</h3>
          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between py-1 border-b border-slate-100">
              <PriorityLabel priority="CRITICAL" />
              <span className="font-mono text-slate-700 tabular-nums">2 hours</span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-100">
              <PriorityLabel priority="HIGH" />
              <span className="font-mono text-slate-700 tabular-nums">12 hours</span>
            </div>
            <div className="flex items-center justify-between py-1 border-b border-slate-100">
              <PriorityLabel priority="MEDIUM" />
              <span className="font-mono text-slate-700 tabular-nums">24 hours</span>
            </div>
            <div className="flex items-center justify-between py-1">
              <PriorityLabel priority="LOW" />
              <span className="font-mono text-slate-700 tabular-nums">48 hours</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
