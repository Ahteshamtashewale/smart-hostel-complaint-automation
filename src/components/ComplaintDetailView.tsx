import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  MessageSquare,
  RotateCcw,
  Send,
  Star,
  Upload,
  UserCheck,
  Wrench,
} from 'lucide-react';
import {
  Complaint,
  ComplaintComment,
  ComplaintHistoryItem,
  ComplaintPriority,
  StaffDirectoryEntry,
  UserProfile,
  UserRole,
} from '../types/hostel.ts';
import {
  addComplaintComment,
  assignComplaintByAdmin,
  confirmAndCloseComplaint,
  fetchComplaintDetails,
  reopenComplaintByStudent,
  updateComplaintByStaff,
} from '../lib/firestoreService.ts';
import { formatSlaCountdown } from '../lib/domain.ts';
import { formatDateTime, PriorityLabel, ResilientImage, StatusLabel } from './StatusMeta.tsx';

interface Props {
  complaint: Complaint;
  profile: UserProfile;
  effectiveRole: UserRole;
  staffRoster: StaffDirectoryEntry[];
  onBack: () => void;
  onRefresh: () => Promise<void>;
}

export function ComplaintDetailView({
  complaint,
  profile,
  effectiveRole,
  staffRoster,
  onBack,
  onRefresh,
}: Props) {
  const [comments, setComments] = useState<ComplaintComment[]>([]);
  const [history, setHistory] = useState<ComplaintHistoryItem[]>([]);
  const [loadingMeta, setLoadingMeta] = useState(true);

  const [commentText, setCommentText] = useState('');
  const [sendingComment, setSendingComment] = useState(false);

  // Staff actions
  const [resolutionNotes, setResolutionNotes] = useState(complaint.resolutionNotes || '');
  const [proofUrl, setProofUrl] = useState(complaint.resolutionProofUrl || '');
  const [uploadingProof, setUploadingProof] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Student confirm/reopen
  const [rating, setRating] = useState<number>(5);
  const [ratingFeedback, setRatingFeedback] = useState('');
  const [reopenReason, setReopenReason] = useState('');
  const [showReopenBox, setShowReopenBox] = useState(false);

  // Admin reassignment
  const [selectedStaffId, setSelectedStaffId] = useState(complaint.assignedStaffId || '');
  const [selectedPriority, setSelectedPriority] = useState<ComplaintPriority>(complaint.priority);
  const [assigning, setAssigning] = useState(false);

  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const loadDetails = async () => {
    setLoadingMeta(true);
    try {
      const data = await fetchComplaintDetails(complaint.id);
      setComments(data.comments);
      setHistory(data.history);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to load complaint timeline.');
    } finally {
      setLoadingMeta(false);
    }
  };

  useEffect(() => {
    loadDetails();
  }, [complaint.id, complaint.status, complaint.reopenCount]);

  const sla = formatSlaCountdown(complaint);
  const canActAsStaff = effectiveRole === 'STAFF' || effectiveRole === 'ADMIN';
  const canConfirmAsStudent =
    (effectiveRole === 'STUDENT' || profile.uid === complaint.studentUid) &&
    (complaint.status === 'RESOLVED' || complaint.status === 'STUDENT_CONFIRMATION');

  const handleUploadProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setActionError(null);
    setUploadingProof(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const resp = await fetch('/api/uploads', { method: 'POST', body: fd });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Proof upload failed.');
      setProofUrl(data.url);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Proof upload failed.');
    } finally {
      setUploadingProof(false);
    }
  };

  const handleStaffTransition = async (nextStatus: 'IN_PROGRESS' | 'STUDENT_CONFIRMATION') => {
    setActionError(null);
    setActionSuccess(null);
    setUpdatingStatus(true);
    try {
      await updateComplaintByStaff({
        complaint,
        actor: profile,
        nextStatus,
        resolutionNotes,
        resolutionProofUrl: proofUrl || undefined,
      });
      setActionSuccess(
        nextStatus === 'IN_PROGRESS'
          ? 'Marked as In Progress.'
          : 'Marked as Resolved and sent to student for confirmation.',
      );
      await onRefresh();
      await loadDetails();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to update complaint status.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleStudentConfirm = async () => {
    setActionError(null);
    setActionSuccess(null);
    setUpdatingStatus(true);
    try {
      await confirmAndCloseComplaint({
        complaint,
        actor: profile,
        rating,
        ratingFeedback,
      });
      setActionSuccess('Resolution confirmed. Complaint is now Closed.');
      await onRefresh();
      await loadDetails();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to confirm resolution.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleStudentReopen = async () => {
    if (reopenReason.trim().length < 5) {
      setActionError('Please describe why the issue is still unresolved (at least 5 characters).');
      return;
    }
    setActionError(null);
    setActionSuccess(null);
    setUpdatingStatus(true);
    try {
      await reopenComplaintByStudent({
        complaint,
        actor: profile,
        reason: reopenReason,
      });
      setShowReopenBox(false);
      setReopenReason('');
      setActionSuccess('Complaint reopened and escalated back to maintenance staff.');
      await onRefresh();
      await loadDetails();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to reopen complaint.');
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleAdminAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    const staff = staffRoster.find((s) => s.id === selectedStaffId);
    if (!staff) {
      setActionError('Select a technician to assign.');
      return;
    }
    setActionError(null);
    setActionSuccess(null);
    setAssigning(true);
    try {
      await assignComplaintByAdmin({
        complaint,
        admin: profile,
        staff,
        priority: selectedPriority,
      });
      setActionSuccess(`Assigned to ${staff.name} (${staff.department}).`);
      await onRefresh();
      await loadDetails();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Assignment failed.');
    } finally {
      setAssigning(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setActionError(null);
    setSendingComment(true);
    try {
      await addComplaintComment({
        complaintId: complaint.id,
        authorUid: profile.uid,
        authorName: profile.displayName,
        authorRole: effectiveRole,
        message: commentText.trim(),
      });
      setCommentText('');
      await loadDetails();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to post comment.');
    } finally {
      setSendingComment(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Complaints
        </button>
        <div className="flex items-center gap-3 text-xs text-slate-500 font-mono tabular-nums">
          <span>{complaint.complaintNumber}</span>
          <span>·</span>
          <PriorityLabel priority={complaint.priority} />
          <span>·</span>
          <StatusLabel status={complaint.status} />
        </div>
      </div>

      {actionError && (
        <div className="p-3.5 rounded-md bg-red-50 border border-red-200 text-sm text-red-700">
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="p-3.5 rounded-md bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
          {actionSuccess}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Main Content (8 cols) */}
        <div className="lg:col-span-8 space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-6">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-1.5">
                  <span className="font-mono font-semibold text-blue-900">{complaint.complaintNumber}</span>
                  <span>·</span>
                  <span>{complaint.category}</span>
                  <span>·</span>
                  <span>{complaint.hostelBlock}</span>
                  <span>·</span>
                  <span className="font-mono">Room {complaint.roomNumber}</span>
                </div>
                <h1 className="text-xl font-bold text-slate-900 leading-snug">{complaint.title}</h1>
              </div>

              <div className="text-right">
                <div className="text-xs text-slate-500 mb-0.5">SLA Status</div>
                <div
                  className={`inline-flex items-center gap-1.5 text-xs font-mono font-semibold tabular-nums ${
                    sla.breached ? 'text-red-700' : sla.urgent ? 'text-amber-700' : 'text-slate-700'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  {sla.label}
                </div>
              </div>
            </div>

            {complaint.isRecurring && (
              <div className="mt-4 p-3.5 bg-amber-50 border border-amber-200 rounded-md flex items-start gap-2.5 text-xs text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold">Recurring Maintenance Pattern Detected:</span>{' '}
                  Room {complaint.roomNumber} ({complaint.hostelBlock}) has reported multiple {complaint.category} incidents. Recommend full infrastructure inspection.
                </div>
              </div>
            )}

            <div className="py-5 border-b border-slate-200">
              <h2 className="text-xs font-semibold text-slate-500 mb-2">Student Description</h2>
              <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">{complaint.description}</p>

              <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-500">
                <span>
                  Reported by <strong className="text-slate-800 font-medium">{complaint.studentName}</strong> ({complaint.studentId})
                </span>
                <span>Submitted {formatDateTime(complaint.createdAtMs)}</span>
                {complaint.reopenCount > 0 && (
                  <span className="text-red-700 font-medium">Reopened {complaint.reopenCount}x</span>
                )}
              </div>
            </div>

            {/* AI Classification Metadata */}
            <div className="py-5 border-b border-slate-200">
              <h2 className="text-xs font-semibold text-slate-500 mb-3">AI Triage &amp; Routing Assessment</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <div className="text-xs text-slate-500">AI Reason</div>
                  <p className="text-slate-800 mt-0.5 leading-relaxed">
                    {complaint.aiReason || 'Automatically routed based on complaint description.'}
                  </p>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Suggested Technician Action</div>
                  <p className="text-slate-800 mt-0.5 leading-relaxed">
                    {complaint.suggestedAction || 'Inspect site, complete repair, and upload resolution proof.'}
                  </p>
                </div>
              </div>
            </div>

            {/* Photos Grid */}
            {(complaint.attachmentUrl || complaint.resolutionProofUrl) && (
              <div className="pt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {complaint.attachmentUrl && (
                  <div>
                    <div className="text-xs font-medium text-slate-600 mb-2">Reported Issue Photo</div>
                    <ResilientImage
                      src={complaint.attachmentUrl}
                      alt={`Issue evidence for ${complaint.complaintNumber}`}
                      className="w-full h-52 object-cover rounded-md border border-slate-200"
                    />
                  </div>
                )}
                {complaint.resolutionProofUrl && (
                  <div>
                    <div className="text-xs font-medium text-slate-600 mb-2">Staff Resolution Proof</div>
                    <ResilientImage
                      src={complaint.resolutionProofUrl}
                      alt={`Resolution proof for ${complaint.complaintNumber}`}
                      className="w-full h-52 object-cover rounded-md border border-slate-200"
                    />
                  </div>
                )}
              </div>
            )}

            {complaint.resolutionNotes && (
              <div className="mt-5 p-4 bg-slate-50 border border-slate-200 rounded-md">
                <div className="text-xs font-semibold text-slate-700 mb-1">Technician Resolution Notes</div>
                <p className="text-sm text-slate-700">{complaint.resolutionNotes}</p>
              </div>
            )}

            {complaint.rating && (
              <div className="mt-5 p-4 bg-emerald-50/70 border border-emerald-200 rounded-md flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-emerald-900">Student Confirmation Rating</div>
                  {complaint.ratingFeedback && (
                    <p className="text-xs text-emerald-800 mt-0.5">{complaint.ratingFeedback}</p>
                  )}
                </div>
                <div className="flex items-center gap-1 text-amber-600 font-mono text-sm font-semibold">
                  <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
                  <span>{complaint.rating} / 5</span>
                </div>
              </div>
            )}
          </div>

          {/* Student Confirmation / Reopen Panel */}
          {canConfirmAsStudent && (
            <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
              <div className="flex items-center gap-2 text-slate-900">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <h2 className="text-base font-bold">Confirm Issue Resolution</h2>
              </div>
              <p className="text-sm text-slate-600">
                Maintenance staff has marked this complaint as resolved. Confirm and rate the service to close the ticket, or reopen it if the issue persists.
              </p>

              {!showReopenBox ? (
                <div className="space-y-4 pt-1">
                  <div>
                    <span className="block text-xs font-medium text-slate-700 mb-2">Service Rating</span>
                    <div className="flex items-center gap-2">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setRating(n)}
                          className={`px-3 py-1.5 text-xs font-mono font-semibold border rounded-md transition-colors cursor-pointer ${
                            rating === n
                              ? 'bg-blue-900 text-white border-blue-900'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          {n} ★
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label htmlFor="ratingFeedback" className="block text-xs font-medium text-slate-700 mb-1.5">
                      Feedback (Optional)
                    </label>
                    <input
                      id="ratingFeedback"
                      type="text"
                      maxLength={500}
                      value={ratingFeedback}
                      onChange={(e) => setRatingFeedback(e.target.value)}
                      placeholder="e.g. Repaired promptly and cleanly"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={updatingStatus}
                      onClick={handleStudentConfirm}
                      className="px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                    >
                      Confirm Resolved &amp; Close
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowReopenBox(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-red-700 bg-white border border-red-300 hover:bg-red-50 rounded-md transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Issue Not Solved — Reopen
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 pt-1">
                  <label htmlFor="reopenReason" className="block text-xs font-medium text-slate-700">
                    Why does this complaint need to be reopened?
                  </label>
                  <textarea
                    id="reopenReason"
                    rows={3}
                    value={reopenReason}
                    onChange={(e) => setReopenReason(e.target.value)}
                    placeholder="Describe what is still broken or recurring..."
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-red-600"
                  />
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={updatingStatus}
                      onClick={handleStudentReopen}
                      className="px-4 py-2 text-sm font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-60 rounded-md cursor-pointer"
                    >
                      Confirm Reopen
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowReopenBox(false)}
                      className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Staff Maintenance Action Panel */}
          {canActAsStaff && complaint.status !== 'CLOSED' && (
            <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
              <div className="flex items-center gap-2 text-slate-900">
                <Wrench className="w-4 h-4 text-blue-800" />
                <h2 className="text-base font-bold">Maintenance Staff Controls</h2>
              </div>

              <div>
                <label htmlFor="resNotes" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Work Log / Resolution Notes
                </label>
                <textarea
                  id="resNotes"
                  rows={3}
                  maxLength={1000}
                  value={resolutionNotes}
                  onChange={(e) => setResolutionNotes(e.target.value)}
                  placeholder="Record parts replaced, inspection findings, and safety verification..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-md hover:bg-slate-100 cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingProof ? 'Uploading proof...' : proofUrl ? 'Proof Photo Attached (Replace)' : 'Upload Fix Proof Photo'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleUploadProof}
                    disabled={uploadingProof}
                    className="hidden"
                  />
                </label>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={updatingStatus || complaint.status === 'IN_PROGRESS'}
                    onClick={() => handleStaffTransition('IN_PROGRESS')}
                    className="px-4 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-50 rounded-md cursor-pointer whitespace-nowrap"
                  >
                    Mark In Progress
                  </button>
                  <button
                    type="button"
                    disabled={updatingStatus}
                    onClick={() => handleStaffTransition('STUDENT_CONFIRMATION')}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-50 rounded-md cursor-pointer whitespace-nowrap"
                  >
                    Mark Resolved &amp; Notify Student
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Comments Discussion Thread */}
          <div className="bg-white border border-slate-200 rounded-lg p-6">
            <div className="flex items-center gap-2 mb-4">
              <MessageSquare className="w-4 h-4 text-slate-600" />
              <h2 className="text-sm font-bold text-slate-900">
                Activity Comments ({comments.length})
              </h2>
            </div>

            {loadingMeta ? (
              <div className="py-4 text-xs text-slate-500">Loading comments...</div>
            ) : comments.length === 0 ? (
              <p className="py-4 text-xs text-slate-500 border-y border-slate-100">
                No comments yet. Use this thread to coordinate room access times or technical updates.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 border-y border-slate-100 mb-4">
                {comments.map((c) => (
                  <div key={c.id} className="py-3.5">
                    <div className="flex items-center justify-between gap-2 text-xs mb-1">
                      <span className="font-semibold text-slate-800">
                        {c.authorName}{' '}
                        <span className="font-normal text-slate-500">· {c.authorRole}</span>
                      </span>
                      <span className="text-slate-400 font-mono tabular-nums">
                        {formatDateTime(c.createdAtMs)}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed">{c.message}</p>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleAddComment} className="mt-4 flex gap-2">
              <input
                type="text"
                maxLength={1200}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write a comment or room availability note..."
                className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="submit"
                disabled={sendingComment || !commentText.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-md cursor-pointer whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" />
                Post
              </button>
            </form>
          </div>
        </div>

        {/* Right Sidebar (4 cols): Assignment + Lifecycle Timeline */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <h2 className="text-sm font-bold text-slate-900">Assignment &amp; SLA</h2>
            <dl className="space-y-3 text-xs">
              <div className="flex justify-between gap-2 py-1 border-b border-slate-100">
                <dt className="text-slate-500">Assigned Staff</dt>
                <dd className="font-semibold text-slate-900 text-right">
                  {complaint.assignedStaffName || 'Pending Assignment'}
                </dd>
              </div>
              <div className="flex justify-between gap-2 py-1 border-b border-slate-100">
                <dt className="text-slate-500">Department</dt>
                <dd className="text-slate-800 text-right">
                  {complaint.assignedDepartment || complaint.recommendedDepartment || 'General'}
                </dd>
              </div>
              <div className="flex justify-between gap-2 py-1 border-b border-slate-100">
                <dt className="text-slate-500">SLA Target</dt>
                <dd className="font-mono text-slate-800 tabular-nums">{complaint.slaHours} Hours</dd>
              </div>
              <div className="flex justify-between gap-2 py-1">
                <dt className="text-slate-500">Deadline</dt>
                <dd className="font-mono text-slate-800 tabular-nums">
                  {formatDateTime(complaint.slaDeadlineMs)}
                </dd>
              </div>
            </dl>

            {effectiveRole === 'ADMIN' && (
              <form onSubmit={handleAdminAssign} className="pt-3 border-t border-slate-200 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                  <UserCheck className="w-3.5 h-3.5 text-blue-800" />
                  <span>Warden Reassignment</span>
                </div>
                <select
                  value={selectedStaffId}
                  onChange={(e) => setSelectedStaffId(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-md"
                >
                  <option value="">Select Maintenance Staff...</option>
                  {staffRoster.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} — {s.department}
                    </option>
                  ))}
                </select>
                <select
                  value={selectedPriority}
                  onChange={(e) => setSelectedPriority(e.target.value as ComplaintPriority)}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-md"
                >
                  <option value="LOW">LOW (48h SLA)</option>
                  <option value="MEDIUM">MEDIUM (24h SLA)</option>
                  <option value="HIGH">HIGH (12h SLA)</option>
                  <option value="CRITICAL">CRITICAL (2h SLA)</option>
                </select>
                <button
                  type="submit"
                  disabled={assigning}
                  className="w-full px-3 py-2 text-xs font-semibold text-white bg-blue-900 hover:bg-blue-800 disabled:opacity-60 rounded-md cursor-pointer"
                >
                  {assigning ? 'Updating Assignment...' : 'Update Assignment'}
                </button>
              </form>
            )}
          </div>

          {/* Complaint Lifecycle Timeline (Section 26) */}
          <div className="bg-white border border-slate-200 rounded-lg p-5">
            <h2 className="text-sm font-bold text-slate-900 mb-4">Complaint Timeline</h2>
            {loadingMeta ? (
              <p className="text-xs text-slate-500">Loading timeline...</p>
            ) : (
              <ol className="relative border-l border-slate-200 ml-2 space-y-5">
                {history.map((item) => (
                  <li key={item.id} className="pl-5 relative">
                    <span
                      className="absolute -left-[5px] top-1.5 w-2.5 h-2.5 rounded-full bg-blue-800 ring-4 ring-white"
                      aria-hidden="true"
                    />
                    <div className="text-xs font-semibold text-slate-900 leading-snug">{item.action}</div>
                    <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                      {formatDateTime(item.createdAtMs)} · {item.actorName}
                    </div>
                    {item.note && (
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">{item.note}</p>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
