import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { User } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from './firebase.ts';
import {
  AIClassificationResult,
  AppNotification,
  AutomationLog,
  Complaint,
  ComplaintCategory,
  ComplaintComment,
  ComplaintHistoryItem,
  ComplaintPriority,
  ComplaintStatus,
  DEFAULT_CATEGORIES,
  DEFAULT_HOSTEL_BLOCKS,
  DEFAULT_STAFF_ROSTER,
  HostelBlock,
  NotificationChannel,
  NotificationSeverity,
  StaffDirectoryEntry,
  UserProfile,
  UserRole,
} from '../types/hostel.ts';
import {
  calculateSlaDeadline,
  findResponsibleStaff,
  formatComplaintNumber,
  isRoomIssueRecurring,
  toEpochMs,
} from './domain.ts';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'ahteshamtashewale@gmail.com';

const SAMPLE_IMAGES = {
  electrical: '/src/assets/images/issue_electrical_spark_1796582815196.jpg',
  plumbing: '/src/assets/images/issue_plumbing_leak_1796582816847.jpg',
  wifi: '/src/assets/images/issue_wifi_router_1796582817218.jpg',
};

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) clean[k] = v;
  }
  return clean;
}

export async function ensureUserProfile(firebaseUser: User): Promise<UserProfile> {
  const path = `users/${firebaseUser.uid}`;
  const ref = doc(db, 'users', firebaseUser.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const isDefaultAdmin =
      firebaseUser.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase() &&
      firebaseUser.emailVerified;

    const role: UserRole = isDefaultAdmin ? 'ADMIN' : 'STUDENT';
    const profilePayload = stripUndefined({
      uid: firebaseUser.uid,
      email: firebaseUser.email || 'user@campus.edu',
      displayName: firebaseUser.displayName || 'Hostel Resident',
      role,
      studentId: role === 'STUDENT' ? `STU-${firebaseUser.uid.slice(0, 6).toUpperCase()}` : undefined,
      hostelBlock: role === 'STUDENT' ? 'A Block (North Wing)' : undefined,
      roomNumber: role === 'STUDENT' ? '204' : undefined,
      department: role === 'ADMIN' ? 'Chief Warden Office' : undefined,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await setDoc(ref, profilePayload);

    if (isDefaultAdmin) {
      try {
        await setDoc(doc(db, 'admins', firebaseUser.uid), {
          uid: firebaseUser.uid,
          grantedBy: 'bootstrap',
          createdAt: serverTimestamp(),
        });
      } catch {
        // Bootstrapped admin already recognized by email rule
      }
    }

    const createdSnap = await getDoc(ref);
    return (createdSnap.data() as UserProfile) ?? (profilePayload as unknown as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateMyProfile(
  uid: string,
  updates: {
    displayName: string;
    studentId?: string;
    hostelBlock?: string;
    roomNumber?: string;
    phone?: string;
  },
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(
      doc(db, 'users', uid),
      stripUndefined({
        displayName: updates.displayName.trim().slice(0, 120),
        studentId: updates.studentId?.trim().slice(0, 40) || '',
        hostelBlock: updates.hostelBlock?.trim().slice(0, 60) || '',
        roomNumber: updates.roomNumber?.trim().slice(0, 30) || '',
        phone: updates.phone?.trim().slice(0, 30) || '',
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserRoleByAdmin(
  targetUid: string,
  role: UserRole,
  department?: string,
): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    await updateDoc(
      doc(db, 'users', targetUid),
      stripUndefined({
        role,
        department: department?.trim().slice(0, 80) || '',
        updatedAt: serverTimestamp(),
      }),
    );
    if (role === 'ADMIN') {
      await setDoc(doc(db, 'admins', targetUid), {
        uid: targetUid,
        grantedBy: auth.currentUser?.uid || 'admin',
        createdAt: serverTimestamp(),
      });
    } else {
      try {
        await deleteDoc(doc(db, 'admins', targetUid));
      } catch {
        // Ignore if not previously an admin
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchReferenceData(): Promise<{
  categories: ComplaintCategory[];
  blocks: HostelBlock[];
  staff: StaffDirectoryEntry[];
  seeded: boolean;
}> {
  try {
    const [catSnap, blockSnap, staffSnap, seedSnap] = await Promise.all([
      getDocs(query(collection(db, 'categories'), where('active', '==', true), limit(50))),
      getDocs(query(collection(db, 'hostel_blocks'), where('active', '==', true), limit(50))),
      getDocs(query(collection(db, 'staff_directory'), where('active', '==', true), limit(50))),
      getDoc(doc(db, 'meta', 'seed_status')).catch(() => null),
    ]);

    const categories = catSnap.docs.map((d) => d.data() as ComplaintCategory);
    const blocks = blockSnap.docs.map((d) => d.data() as HostelBlock);
    const staff = staffSnap.docs.map((d) => d.data() as StaffDirectoryEntry);

    return {
      categories:
        categories.length > 0
          ? categories
          : DEFAULT_CATEGORIES.map((c) => ({ ...c, active: true })),
      blocks:
        blocks.length > 0
          ? blocks
          : DEFAULT_HOSTEL_BLOCKS.map((b) => ({ ...b, active: true })),
      staff:
        staff.length > 0
          ? staff
          : DEFAULT_STAFF_ROSTER.map((s) => ({ ...s, active: true })),
      seeded: Boolean(seedSnap && seedSnap.exists() && seedSnap.data()?.seeded),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'categories|hostel_blocks|staff_directory');
  }
}

export async function fetchComplaintsForRole(
  uid: string,
  role: UserRole,
): Promise<Complaint[]> {
  const path = 'complaints';
  try {
    const q =
      role === 'ADMIN' || role === 'STAFF'
        ? query(collection(db, 'complaints'), orderBy('createdAt', 'desc'), limit(100))
        : query(
            collection(db, 'complaints'),
            where('studentUid', '==', uid),
            limit(100),
          );

    const snap = await getDocs(q);
    const items = snap.docs.map((d) => {
      const data = d.data() as Omit<Complaint, 'id'>;
      return {
        ...data,
        id: d.id,
        createdAtMs: toEpochMs(data.createdAt, data.slaDeadlineMs - data.slaHours * 3600000),
      } as Complaint;
    });

    return items.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllUsersAdmin(): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(100)));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchNotifications(uid: string, isAdminUser: boolean): Promise<AppNotification[]> {
  const path = 'notifications';
  try {
    const q = isAdminUser
      ? query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(50))
      : query(collection(db, 'notifications'), where('recipientUid', '==', uid), limit(50));

    const snap = await getDocs(q);
    const list = snap.docs.map((d) => {
      const data = d.data() as Omit<AppNotification, 'id'>;
      return {
        ...data,
        id: d.id,
        createdAtMs: toEpochMs(data.createdAt),
      };
    });
    return list.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchAutomationLogs(uid: string, isAdminUser: boolean): Promise<AutomationLog[]> {
  const path = 'automation_logs';
  try {
    const q = isAdminUser
      ? query(collection(db, 'automation_logs'), orderBy('createdAt', 'desc'), limit(40))
      : query(collection(db, 'automation_logs'), where('executedByUid', '==', uid), limit(40));

    const snap = await getDocs(q);
    const logs = snap.docs.map((d) => {
      const data = d.data() as Omit<AutomationLog, 'id'>;
      return {
        ...data,
        id: d.id,
        createdAtMs: toEpochMs(data.createdAt),
      };
    });
    return logs.sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchComplaintDetails(complaintId: string): Promise<{
  comments: ComplaintComment[];
  history: ComplaintHistoryItem[];
}> {
  try {
    const [commentsSnap, historySnap] = await Promise.all([
      getDocs(query(collection(db, 'complaints', complaintId, 'comments'), limit(100))),
      getDocs(query(collection(db, 'complaints', complaintId, 'history'), limit(100))),
    ]);

    const comments = commentsSnap.docs
      .map((d) => {
        const data = d.data() as Omit<ComplaintComment, 'id'>;
        return { ...data, id: d.id, createdAtMs: toEpochMs(data.createdAt) };
      })
      .sort((a, b) => (a.createdAtMs ?? 0) - (b.createdAtMs ?? 0));

    const history = historySnap.docs
      .map((d) => {
        const data = d.data() as Omit<ComplaintHistoryItem, 'id'>;
        return { ...data, id: d.id, createdAtMs: toEpochMs(data.createdAt) };
      })
      .sort((a, b) => (a.createdAtMs ?? 0) - (b.createdAtMs ?? 0));

    return { comments, history };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `complaints/${complaintId}/comments|history`);
  }
}

async function allocateNextComplaintNumber(): Promise<string> {
  const counterRef = doc(db, 'counters', 'complaint_seq');
  try {
    const nextSeq = await runTransaction(db, async (tx) => {
      const snap = await tx.get(counterRef);
      if (!snap.exists()) {
        tx.set(counterRef, { seq: 1, updatedAt: serverTimestamp() });
        return 1;
      }
      const current = Number(snap.data().seq || 0);
      const updated = current + 1;
      tx.update(counterRef, { seq: updated, updatedAt: serverTimestamp() });
      return updated;
    });
    return formatComplaintNumber(nextSeq);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'counters/complaint_seq');
  }
}

export async function createComplaintWithAutomation(input: {
  profile: UserProfile;
  studentName: string;
  studentId: string;
  hostelBlock: string;
  roomNumber: string;
  preferredCategory?: string;
  title: string;
  description: string;
  attachmentUrl?: string;
  existingComplaints: Complaint[];
  staffRoster: StaffDirectoryEntry[];
  availableCategories: string[];
}): Promise<{
  complaint: Complaint;
  aiResult: AIClassificationResult;
  dispatchSummary: {
    telegramPreview: string;
    channels: Record<string, { sent: boolean; detail: string }>;
  };
}> {
  // 1. Call server-side Gemini AI classification endpoint
  const classifyResp = await fetch('/api/ai/classify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: input.title,
      description: input.description,
      preferredCategory: input.preferredCategory || undefined,
      availableCategories: input.availableCategories,
    }),
  });

  if (!classifyResp.ok) {
    const errBody = await classifyResp.json().catch(() => ({}));
    throw new Error(errBody.error || 'AI complaint classification failed.');
  }

  const aiResult = (await classifyResp.json()) as AIClassificationResult & {
    slaHours: number;
    slaDeadlineMs: number;
  };

  // 2. Allocate unique sequential complaint number HST-YYYY-NNNNN
  const complaintNumber = await allocateNextComplaintNumber();
  const complaintId = makeId('cmp');
  const nowMs = Date.now();
  const sla = calculateSlaDeadline(aiResult.priority, nowMs);

  // 3. Auto-match responsible staff
  const assignedStaff = findResponsibleStaff(
    aiResult.category,
    aiResult.recommended_department,
    input.staffRoster,
  );

  // 4. Recurring room+category detection
  const isRecurring = isRoomIssueRecurring(
    input.existingComplaints,
    input.hostelBlock,
    input.roomNumber,
    aiResult.category,
  );

  const initialStatus: ComplaintStatus = assignedStaff ? 'ASSIGNED' : 'SUBMITTED';

  const complaintPayload = stripUndefined({
    complaintNumber,
    studentUid: input.profile.uid,
    studentName: input.studentName.trim().slice(0, 120),
    studentId: input.studentId.trim().slice(0, 40),
    hostelBlock: input.hostelBlock.trim().slice(0, 60),
    roomNumber: input.roomNumber.trim().slice(0, 30),
    title: input.title.trim().slice(0, 160),
    description: input.description.trim().slice(0, 2000),
    category: aiResult.category.slice(0, 80),
    aiCategory: aiResult.category.slice(0, 80),
    aiReason: aiResult.reason.slice(0, 600),
    recommendedDepartment: aiResult.recommended_department.slice(0, 100),
    suggestedAction: aiResult.suggested_action.slice(0, 600),
    priority: aiResult.priority,
    status: initialStatus,
    assignedStaffId: assignedStaff?.id,
    assignedStaffUid: assignedStaff?.uid || undefined,
    assignedStaffName: assignedStaff?.name,
    assignedDepartment: assignedStaff?.department || aiResult.recommended_department.slice(0, 100),
    attachmentUrl: input.attachmentUrl || undefined,
    slaHours: sla.slaHours,
    slaDeadlineMs: sla.slaDeadlineMs,
    isOverdue: false,
    isRecurring,
    reopenCount: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    // 5. Persist complaint
    await setDoc(doc(db, 'complaints', complaintId), complaintPayload);

    // 6. Write timeline history entries
    const historyEntries: Array<{
      action: string;
      actorRole: 'STUDENT' | 'SYSTEM';
      actorName: string;
      fromStatus?: string;
      toStatus: string;
      note: string;
    }> = [
      {
        action: 'Complaint submitted',
        actorRole: 'STUDENT',
        actorName: input.studentName.trim(),
        toStatus: 'SUBMITTED',
        note: `Submitted for ${input.hostelBlock}, Room ${input.roomNumber}.`,
      },
      {
        action: `AI classified as ${aiResult.category} (${aiResult.priority})`,
        actorRole: 'SYSTEM',
        actorName: 'n8n AI Triage Engine',
        fromStatus: 'SUBMITTED',
        toStatus: 'AI_ANALYZING',
        note: aiResult.reason.slice(0, 450),
      },
      {
        action: assignedStaff
          ? `Assigned to ${assignedStaff.name} (${assignedStaff.department})`
          : 'Escalated to Warden (No department technician available)',
        actorRole: 'SYSTEM',
        actorName: 'n8n Assignment Router',
        fromStatus: 'AI_ANALYZING',
        toStatus: initialStatus,
        note: `SLA deadline set to ${sla.slaHours} hours.${isRecurring ? ' Flagged as recurring room issue.' : ''}`,
      },
    ];

    for (let i = 0; i < historyEntries.length; i += 1) {
      const entry = historyEntries[i];
      await setDoc(doc(db, 'complaints', complaintId, 'history', makeId(`hist${i}`)), stripUndefined({
        complaintId,
        actorUid: input.profile.uid,
        actorName: entry.actorName.slice(0, 120),
        actorRole: entry.actorRole,
        action: entry.action.slice(0, 140),
        fromStatus: entry.fromStatus,
        toStatus: entry.toStatus,
        note: entry.note.slice(0, 500),
        createdAt: serverTimestamp(),
      }));
    }

    // 7. Create student in-app notification
    const notifSeverity: NotificationSeverity =
      aiResult.priority === 'CRITICAL' ? 'CRITICAL' : aiResult.priority === 'HIGH' ? 'WARNING' : 'INFO';

    await setDoc(doc(db, 'notifications', makeId('ntf')), {
      recipientUid: input.profile.uid,
      complaintId,
      complaintNumber,
      title: `Complaint ${complaintNumber} received`,
      message: assignedStaff
        ? `Classified as ${aiResult.category} (${aiResult.priority}) and assigned to ${assignedStaff.name} (${assignedStaff.department}). SLA: ${sla.slaHours}h.`
        : `Classified as ${aiResult.category} (${aiResult.priority}). Escalated to Warden for immediate assignment.`,
      channel: 'IN_APP' as NotificationChannel,
      severity: notifSeverity,
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `complaints/${complaintId}`);
  }

  // 8. Dispatch n8n webhook, Telegram alert, and SMTP email via server
  let dispatchSummary = {
    telegramPreview: '',
    channels: {} as Record<string, { sent: boolean; detail: string }>,
  };

  try {
    const dispatchResp = await fetch('/api/automation/dispatch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event: 'COMPLAINT_CREATED',
        complaintNumber,
        title: input.title,
        category: aiResult.category,
        priority: aiResult.priority,
        hostelBlock: input.hostelBlock,
        roomNumber: input.roomNumber,
        assignedStaffName: assignedStaff?.name,
        assignedDepartment: assignedStaff?.department || aiResult.recommended_department,
        slaHours: sla.slaHours,
        studentEmail: input.profile.email,
      }),
    });
    if (dispatchResp.ok) {
      dispatchSummary = await dispatchResp.json();
    }
  } catch {
    // Non-fatal external dispatch issue
  }

  // 9. Log workflow execution
  try {
    await setDoc(doc(db, 'automation_logs', makeId('auto')), {
      complaintId,
      complaintNumber,
      workflowName: 'Hostel Complaint Automation',
      triggerEvent: 'COMPLAINT_CREATED',
      status: 'SUCCESS',
      summary: `AI -> ${aiResult.category} (${aiResult.priority}, ${sla.slaHours}h SLA) -> ${
        assignedStaff ? assignedStaff.name : 'Warden Escalation'
      }${isRecurring ? ' [RECURRING]' : ''}`.slice(0, 600),
      executedByUid: input.profile.uid,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit log write
  }

  return {
    complaint: {
      ...(complaintPayload as unknown as Complaint),
      id: complaintId,
      createdAtMs: nowMs,
    },
    aiResult,
    dispatchSummary,
  };
}

export async function addComplaintComment(params: {
  complaintId: string;
  authorUid: string;
  authorName: string;
  authorRole: UserRole;
  message: string;
}): Promise<void> {
  const commentId = makeId('cmt');
  const path = `complaints/${params.complaintId}/comments/${commentId}`;
  try {
    await setDoc(doc(db, 'complaints', params.complaintId, 'comments', commentId), {
      complaintId: params.complaintId,
      authorUid: params.authorUid,
      authorName: params.authorName.trim().slice(0, 120),
      authorRole: params.authorRole,
      message: params.message.trim().slice(0, 1200),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateComplaintByStaff(params: {
  complaint: Complaint;
  actor: UserProfile;
  nextStatus: 'IN_PROGRESS' | 'RESOLVED' | 'STUDENT_CONFIRMATION';
  resolutionNotes?: string;
  resolutionProofUrl?: string;
}): Promise<void> {
  const path = `complaints/${params.complaint.id}`;
  const isResolvedStep = params.nextStatus === 'RESOLVED' || params.nextStatus === 'STUDENT_CONFIRMATION';

  try {
    const updatePayload = stripUndefined({
      status: params.nextStatus,
      resolutionNotes: params.resolutionNotes?.trim().slice(0, 1000),
      resolutionProofUrl: params.resolutionProofUrl || undefined,
      resolvedAtMs: isResolvedStep ? Date.now() : undefined,
      updatedAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'complaints', params.complaint.id), updatePayload);

    await setDoc(doc(db, 'complaints', params.complaint.id, 'history', makeId('hist')), stripUndefined({
      complaintId: params.complaint.id,
      actorUid: params.actor.uid,
      actorName: params.actor.displayName.slice(0, 120),
      actorRole: params.actor.role,
      action:
        params.nextStatus === 'IN_PROGRESS'
          ? 'Staff started repair work'
          : 'Complaint marked as resolved — awaiting student confirmation',
      fromStatus: params.complaint.status,
      toStatus: params.nextStatus,
      note: params.resolutionNotes?.trim().slice(0, 500) || 'Status updated by maintenance staff.',
      createdAt: serverTimestamp(),
    }));

    await setDoc(doc(db, 'notifications', makeId('ntf')), {
      recipientUid: params.complaint.studentUid,
      complaintId: params.complaint.id,
      complaintNumber: params.complaint.complaintNumber,
      title:
        params.nextStatus === 'IN_PROGRESS'
          ? `${params.complaint.complaintNumber} is now in progress`
          : `${params.complaint.complaintNumber} resolved — please confirm`,
      message:
        params.nextStatus === 'IN_PROGRESS'
          ? `${params.actor.displayName} has started working on "${params.complaint.title}".`
          : `Maintenance marked "${params.complaint.title}" as resolved. Please confirm resolution or reopen if the issue persists.`,
      channel: 'IN_APP' as NotificationChannel,
      severity: (isResolvedStep ? 'SUCCESS' : 'INFO') as NotificationSeverity,
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function confirmAndCloseComplaint(params: {
  complaint: Complaint;
  actor: UserProfile;
  rating: number;
  ratingFeedback?: string;
}): Promise<void> {
  const path = `complaints/${params.complaint.id}`;
  try {
    await updateDoc(
      doc(db, 'complaints', params.complaint.id),
      stripUndefined({
        status: 'CLOSED',
        closedAtMs: Date.now(),
        rating: Math.min(5, Math.max(1, Math.round(params.rating))),
        ratingFeedback: params.ratingFeedback?.trim().slice(0, 500) || '',
        updatedAt: serverTimestamp(),
      }),
    );

    await setDoc(doc(db, 'complaints', params.complaint.id, 'history', makeId('hist')), {
      complaintId: params.complaint.id,
      actorUid: params.actor.uid,
      actorName: params.actor.displayName.slice(0, 120),
      actorRole: 'STUDENT',
      action: `Student confirmed resolution (${params.rating}/5 rating) — Complaint closed`,
      fromStatus: params.complaint.status,
      toStatus: 'CLOSED',
      note: params.ratingFeedback?.trim().slice(0, 500) || 'Verified fixed by student.',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reopenComplaintByStudent(params: {
  complaint: Complaint;
  actor: UserProfile;
  reason: string;
}): Promise<void> {
  const path = `complaints/${params.complaint.id}`;
  try {
    await updateDoc(doc(db, 'complaints', params.complaint.id), {
      status: 'REOPENED',
      reopenCount: (params.complaint.reopenCount || 0) + 1,
      updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'complaints', params.complaint.id, 'history', makeId('hist')), {
      complaintId: params.complaint.id,
      actorUid: params.actor.uid,
      actorName: params.actor.displayName.slice(0, 120),
      actorRole: 'STUDENT',
      action: 'Student reopened complaint (issue persists)',
      fromStatus: params.complaint.status,
      toStatus: 'REOPENED',
      note: params.reason.trim().slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function assignComplaintByAdmin(params: {
  complaint: Complaint;
  admin: UserProfile;
  staff: StaffDirectoryEntry;
  priority?: ComplaintPriority;
}): Promise<void> {
  const path = `complaints/${params.complaint.id}`;
  const nextPriority = params.priority || params.complaint.priority;
  const sla = calculateSlaDeadline(nextPriority, params.complaint.createdAtMs || Date.now());

  try {
    await updateDoc(
      doc(db, 'complaints', params.complaint.id),
      stripUndefined({
        assignedStaffId: params.staff.id,
        assignedStaffUid: params.staff.uid || '',
        assignedStaffName: params.staff.name,
        assignedDepartment: params.staff.department,
        priority: nextPriority,
        slaHours: sla.slaHours,
        slaDeadlineMs: sla.slaDeadlineMs,
        status: params.complaint.status === 'SUBMITTED' || params.complaint.status === 'REOPENED' ? 'ASSIGNED' : params.complaint.status,
        updatedAt: serverTimestamp(),
      }),
    );

    await setDoc(doc(db, 'complaints', params.complaint.id, 'history', makeId('hist')), {
      complaintId: params.complaint.id,
      actorUid: params.admin.uid,
      actorName: params.admin.displayName.slice(0, 120),
      actorRole: 'ADMIN',
      action: `Assigned to ${params.staff.name} (${params.staff.department})`,
      fromStatus: params.complaint.status,
      toStatus: params.complaint.status === 'SUBMITTED' || params.complaint.status === 'REOPENED' ? 'ASSIGNED' : params.complaint.status,
      note: `Manual assignment by Warden/Admin. Priority: ${nextPriority} (${sla.slaHours}h SLA).`,
      createdAt: serverTimestamp(),
    });

    await setDoc(doc(db, 'notifications', makeId('ntf')), {
      recipientUid: params.complaint.studentUid,
      complaintId: params.complaint.id,
      complaintNumber: params.complaint.complaintNumber,
      title: `Assigned: ${params.complaint.complaintNumber}`,
      message: `Your complaint has been assigned to ${params.staff.name} (${params.staff.department}).`,
      channel: 'IN_APP' as NotificationChannel,
      severity: 'INFO' as NotificationSeverity,
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createCategoryAdmin(cat: {
  name: string;
  department: string;
  defaultSlaHours: number;
  description: string;
}): Promise<void> {
  const id = cat.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50) || makeId('cat');
  const path = `categories/${id}`;
  try {
    await setDoc(doc(db, 'categories', id), {
      id,
      name: cat.name.trim().slice(0, 80),
      department: cat.department.trim().slice(0, 80),
      defaultSlaHours: Math.min(168, Math.max(1, Number(cat.defaultSlaHours) || 24)),
      description: cat.description.trim().slice(0, 300),
      active: true,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createHostelBlockAdmin(block: {
  name: string;
  code: string;
  wardenName: string;
  totalFloors: number;
  totalRooms: number;
}): Promise<void> {
  const id = `block-${block.code.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString().slice(-4)}`;
  const path = `hostel_blocks/${id}`;
  try {
    await setDoc(doc(db, 'hostel_blocks', id), {
      id,
      name: block.name.trim().slice(0, 80),
      code: block.code.trim().toUpperCase().slice(0, 20),
      wardenName: block.wardenName.trim().slice(0, 100),
      totalFloors: Math.min(50, Math.max(1, Number(block.totalFloors) || 4)),
      totalRooms: Math.min(1000, Math.max(1, Number(block.totalRooms) || 100)),
      active: true,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createStaffDirectoryAdmin(staff: {
  name: string;
  department: string;
  specialty: string;
}): Promise<void> {
  const id = makeId('staff');
  const path = `staff_directory/${id}`;
  try {
    await setDoc(doc(db, 'staff_directory', id), {
      id,
      name: staff.name.trim().slice(0, 120),
      department: staff.department.trim().slice(0, 80),
      specialty: staff.specialty.trim().slice(0, 80),
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function seedCampusDemoDataset(admin: UserProfile): Promise<{ seededCount: number }> {
  const metaRef = doc(db, 'meta', 'seed_status');
  const existingMeta = await getDoc(metaRef);
  if (existingMeta.exists() && existingMeta.data()?.seeded) {
    return { seededCount: 0 };
  }

  try {
    const parentBatch = writeBatch(db);
    const childBatch = writeBatch(db);

    for (const cat of DEFAULT_CATEGORIES) {
      parentBatch.set(doc(db, 'categories', cat.id), {
        ...cat,
        active: true,
        createdAt: serverTimestamp(),
      });
    }

    for (const block of DEFAULT_HOSTEL_BLOCKS) {
      parentBatch.set(doc(db, 'hostel_blocks', block.id), {
        ...block,
        active: true,
        createdAt: serverTimestamp(),
      });
    }

    for (const s of DEFAULT_STAFF_ROSTER) {
      parentBatch.set(doc(db, 'staff_directory', s.id), {
        ...s,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const nowMs = Date.now();
    const hourMs = 3600 * 1000;

    const samples: Array<{
      id: string;
      seq: number;
      studentName: string;
      studentId: string;
      hostelBlock: string;
      roomNumber: string;
      title: string;
      description: string;
      category: string;
      priority: ComplaintPriority;
      status: ComplaintStatus;
      aiReason: string;
      department: string;
      suggestedAction: string;
      staffId: string;
      staffName: string;
      attachmentUrl?: string;
      resolutionNotes?: string;
      ageHours: number;
      resolvedHoursAgo?: number;
      closedHoursAgo?: number;
      rating?: number;
      ratingFeedback?: string;
      isRecurring: boolean;
    }> = [
      {
        id: 'cmp_seed_001',
        seq: 1,
        studentName: 'Aarav Kulkarni',
        studentId: 'CS2026014',
        hostelBlock: 'A Block (North Wing)',
        roomNumber: '204',
        title: 'Electrical socket sparking near study desk',
        description: 'There is a visible spark and faint burning smell coming from the wall electrical socket next to the wooden desk when plugging in my laptop charger.',
        category: 'Electrical',
        priority: 'CRITICAL',
        status: 'IN_PROGRESS',
        aiReason: 'Electrical sparking poses an immediate fire and electrocution hazard requiring emergency isolation.',
        department: 'Electrical Maintenance',
        suggestedAction: 'Isolate Room 204 MCB immediately, inspect burnt terminal wiring, and replace 16A socket module.',
        staffId: 'staff-electrical-1',
        staffName: 'Ramesh Patil',
        attachmentUrl: SAMPLE_IMAGES.electrical,
        ageHours: 3.2,
        isRecurring: false,
      },
      {
        id: 'cmp_seed_002',
        seq: 2,
        studentName: 'Riya Deshpande',
        studentId: 'EC2026089',
        hostelBlock: 'B Block (East Wing)',
        roomNumber: '312',
        title: 'Continuous water leak under bathroom washbasin pipe',
        description: 'Water is leaking continuously from the stainless steel drain pipe joint beneath the bathroom washbasin, flooding the ceramic floor tiles.',
        category: 'Plumbing',
        priority: 'MEDIUM',
        status: 'ASSIGNED',
        aiReason: 'Continuous washbasin pipe leakage causes water wastage and floor slip hazard inside student quarters.',
        department: 'Plumbing Maintenance',
        suggestedAction: 'Replace degraded rubber washer and re-seal trap coupling nut.',
        staffId: 'staff-plumbing-1',
        staffName: 'Suresh Jadhav',
        attachmentUrl: SAMPLE_IMAGES.plumbing,
        ageHours: 5.5,
        isRecurring: false,
      },
      {
        id: 'cmp_seed_003',
        seq: 3,
        studentName: 'Kabir Mehta',
        studentId: 'IT2026042',
        hostelBlock: 'A Block (North Wing)',
        roomNumber: '204',
        title: 'WiFi outage affecting entire 2nd floor corridor',
        description: 'WiFi is completely down for the entire 2nd floor of A Block. The hallway ceiling access point outside Room 204 shows a solid amber error light.',
        category: 'Internet/WiFi',
        priority: 'HIGH',
        status: 'IN_PROGRESS',
        aiReason: 'Block-wide WiFi disruption impacts multiple students during coursework and examination preparation.',
        department: 'Network Administration',
        suggestedAction: 'Check PoE switch port uplink on floor rack and reprovision ceiling AP_04.',
        staffId: 'staff-network-1',
        staffName: 'Vikram Sharma',
        attachmentUrl: SAMPLE_IMAGES.wifi,
        ageHours: 4.0,
        isRecurring: true,
      },
      {
        id: 'cmp_seed_004',
        seq: 4,
        studentName: 'Sneha Joshi',
        studentId: 'ME2026105',
        hostelBlock: 'C Block (West Wing)',
        roomNumber: '108',
        title: 'Tube light not working in study area',
        description: 'The main LED tube light above the study table is flickering intermittently and fails to turn on consistently.',
        category: 'Electrical',
        priority: 'LOW',
        status: 'STUDENT_CONFIRMATION',
        aiReason: 'Single room lighting failure is non-hazardous and routine maintenance within standard 48h SLA.',
        department: 'Electrical Maintenance',
        suggestedAction: 'Replace 20W LED batten fixture and test wall rocker switch.',
        staffId: 'staff-electrical-1',
        staffName: 'Ramesh Patil',
        resolutionNotes: 'Replaced faulty 20W LED batten tube and tightened switch terminal.',
        ageHours: 14,
        resolvedHoursAgo: 1.5,
        isRecurring: false,
      },
      {
        id: 'cmp_seed_005',
        seq: 5,
        studentName: 'Kabir Mehta',
        studentId: 'IT2026042',
        hostelBlock: 'A Block (North Wing)',
        roomNumber: '204',
        title: 'Recurring WiFi signal drops every evening',
        description: 'Second report this week: WiFi disconnects repeatedly after 8 PM in Room 204 and nearby rooms despite reconnecting.',
        category: 'Internet/WiFi',
        priority: 'HIGH',
        status: 'CLOSED',
        aiReason: 'Repeated evening connectivity loss indicates AP thermal or DHCP lease exhaustion.',
        department: 'Network Administration',
        suggestedAction: 'Audit AP_04 firmware logs and expand floor VLAN DHCP pool.',
        staffId: 'staff-network-1',
        staffName: 'Vikram Sharma',
        resolutionNotes: 'Reset AP channel allocation and cleared stale DHCP leases.',
        ageHours: 52,
        resolvedHoursAgo: 44,
        closedHoursAgo: 42,
        rating: 4,
        ratingFeedback: 'Worked for two days before dropping again today.',
        isRecurring: true,
      },
      {
        id: 'cmp_seed_006',
        seq: 6,
        studentName: 'Devika Nair',
        studentId: 'CE2026073',
        hostelBlock: 'B Block (East Wing)',
        roomNumber: '219',
        title: 'Corridor drinking water cooler not dispensing',
        description: 'The RO drinking water dispenser on B Block 2nd floor has zero flow and the filter warning beep is active.',
        category: 'Water Supply',
        priority: 'HIGH',
        status: 'CLOSED',
        aiReason: 'Loss of clean drinking water supply affects an entire residential wing.',
        department: 'Water Works & Utilities',
        suggestedAction: 'Flush RO inlet valve, replace sediment cartridge, and verify TDS level.',
        staffId: 'staff-water-1',
        staffName: 'Nitin Bhosale',
        resolutionNotes: 'Replaced clogged sediment filter cartridge and sanitized outlet taps. TDS verified at 85 ppm.',
        ageHours: 36,
        resolvedHoursAgo: 31,
        closedHoursAgo: 29,
        rating: 5,
        ratingFeedback: 'Very quick repair and clean water flow restored.',
        isRecurring: false,
      },
    ];

    for (const s of samples) {
      const createdAtMs = nowMs - s.ageHours * hourMs;
      const sla = calculateSlaDeadline(s.priority, createdAtMs);
      const isOverdue =
        s.status !== 'CLOSED' && s.status !== 'RESOLVED' && s.status !== 'STUDENT_CONFIRMATION' && nowMs > sla.slaDeadlineMs;

      parentBatch.set(
        doc(db, 'complaints', s.id),
        stripUndefined({
          complaintNumber: formatComplaintNumber(s.seq),
          studentUid: admin.uid,
          studentName: s.studentName,
          studentId: s.studentId,
          hostelBlock: s.hostelBlock,
          roomNumber: s.roomNumber,
          title: s.title,
          description: s.description,
          category: s.category,
          aiCategory: s.category,
          aiReason: s.aiReason,
          recommendedDepartment: s.department,
          suggestedAction: s.suggestedAction,
          priority: s.priority,
          status: s.status,
          assignedStaffId: s.staffId,
          assignedStaffName: s.staffName,
          assignedDepartment: s.department,
          attachmentUrl: s.attachmentUrl,
          resolutionNotes: s.resolutionNotes,
          slaHours: sla.slaHours,
          slaDeadlineMs: sla.slaDeadlineMs,
          resolvedAtMs: s.resolvedHoursAgo ? nowMs - s.resolvedHoursAgo * hourMs : undefined,
          closedAtMs: s.closedHoursAgo ? nowMs - s.closedHoursAgo * hourMs : undefined,
          isOverdue,
          isRecurring: s.isRecurring,
          reopenCount: 0,
          rating: s.rating,
          ratingFeedback: s.ratingFeedback,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );

      childBatch.set(doc(db, 'complaints', s.id, 'history', `hist_${s.seq}_1`), {
        complaintId: s.id,
        actorUid: admin.uid,
        actorName: s.studentName,
        actorRole: 'STUDENT',
        action: 'Complaint submitted',
        toStatus: 'SUBMITTED',
        note: `Filed for ${s.hostelBlock}, Room ${s.roomNumber}.`,
        createdAt: serverTimestamp(),
      });

      childBatch.set(doc(db, 'complaints', s.id, 'history', `hist_${s.seq}_2`), {
        complaintId: s.id,
        actorUid: admin.uid,
        actorName: 'n8n AI Triage Engine',
        actorRole: 'SYSTEM',
        action: `AI classified as ${s.category} (${s.priority})`,
        fromStatus: 'SUBMITTED',
        toStatus: 'ASSIGNED',
        note: `Assigned to ${s.staffName} (${s.department}). SLA: ${sla.slaHours}h.`,
        createdAt: serverTimestamp(),
      });
    }

    parentBatch.set(doc(db, 'counters', 'complaint_seq'), {
      seq: samples.length,
      updatedAt: serverTimestamp(),
    });

    childBatch.set(doc(db, 'notifications', 'ntf_seed_critical'), {
      recipientUid: admin.uid,
      complaintId: 'cmp_seed_001',
      complaintNumber: formatComplaintNumber(1),
      title: 'CRITICAL Overdue Alert: HST-2026-00001',
      message: 'Electrical socket sparking in A Block Room 204 exceeded 2-hour SLA. Immediate warden escalation triggered.',
      channel: 'TELEGRAM',
      severity: 'CRITICAL',
      read: false,
      createdAt: serverTimestamp(),
    });

    childBatch.set(doc(db, 'automation_logs', 'auto_seed_001'), {
      complaintId: 'cmp_seed_001',
      complaintNumber: formatComplaintNumber(1),
      workflowName: 'Hostel Complaint Automation',
      triggerEvent: 'CRITICAL_SLA_ESCALATION',
      status: 'SUCCESS',
      summary: 'Detected CRITICAL electrical hazard -> Assigned Ramesh Patil (2h SLA) -> Dispatched Telegram & Warden alert.',
      executedByUid: admin.uid,
      createdAt: serverTimestamp(),
    });

    childBatch.set(metaRef, {
      seeded: true,
      seededBy: admin.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Commit parent complaints and master data first so Firestore exists() checks succeed for child subcollections
    await parentBatch.commit();
    await childBatch.commit();
    return { seededCount: samples.length };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seedCampusDemoDataset');
  }
}
