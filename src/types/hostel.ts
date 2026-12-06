export type UserRole = 'STUDENT' | 'STAFF' | 'ADMIN';

export type ComplaintPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type ComplaintStatus =
  | 'SUBMITTED'
  | 'AI_ANALYZING'
  | 'ASSIGNED'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'STUDENT_CONFIRMATION'
  | 'CLOSED'
  | 'REOPENED';

export type NotificationChannel = 'IN_APP' | 'TELEGRAM' | 'EMAIL';
export type NotificationSeverity = 'INFO' | 'SUCCESS' | 'WARNING' | 'CRITICAL';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  studentId?: string;
  hostelBlock?: string;
  roomNumber?: string;
  department?: string;
  phone?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StaffDirectoryEntry {
  id: string;
  uid?: string;
  name: string;
  department: string;
  specialty: string;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ComplaintCategory {
  id: string;
  name: string;
  department: string;
  defaultSlaHours: number;
  description?: string;
  active: boolean;
  createdAt?: unknown;
}

export interface HostelBlock {
  id: string;
  name: string;
  code: string;
  wardenName: string;
  totalFloors: number;
  totalRooms: number;
  active: boolean;
  createdAt?: unknown;
}

export interface Complaint {
  id: string;
  complaintNumber: string;
  studentUid: string;
  studentName: string;
  studentId: string;
  hostelBlock: string;
  roomNumber: string;
  title: string;
  description: string;
  category: string;
  aiCategory?: string;
  aiReason?: string;
  recommendedDepartment?: string;
  suggestedAction?: string;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  assignedStaffId?: string;
  assignedStaffUid?: string;
  assignedStaffName?: string;
  assignedDepartment?: string;
  attachmentUrl?: string;
  resolutionProofUrl?: string;
  resolutionNotes?: string;
  slaHours: number;
  slaDeadlineMs: number;
  resolvedAtMs?: number;
  closedAtMs?: number;
  isOverdue: boolean;
  isRecurring: boolean;
  reopenCount: number;
  rating?: number;
  ratingFeedback?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  createdAtMs?: number;
}

export interface ComplaintComment {
  id: string;
  complaintId: string;
  authorUid: string;
  authorName: string;
  authorRole: UserRole;
  message: string;
  createdAt?: unknown;
  createdAtMs?: number;
}

export interface ComplaintHistoryItem {
  id: string;
  complaintId: string;
  actorUid: string;
  actorName: string;
  actorRole: UserRole | 'SYSTEM';
  action: string;
  fromStatus?: string;
  toStatus?: string;
  note?: string;
  createdAt?: unknown;
  createdAtMs?: number;
}

export interface AppNotification {
  id: string;
  recipientUid: string;
  complaintId: string;
  complaintNumber: string;
  title: string;
  message: string;
  channel: NotificationChannel;
  severity: NotificationSeverity;
  read: boolean;
  createdAt?: unknown;
  createdAtMs?: number;
}

export interface AutomationLog {
  id: string;
  complaintId: string;
  complaintNumber: string;
  workflowName: string;
  triggerEvent: string;
  status: 'SUCCESS' | 'PARTIAL' | 'FAILED';
  summary: string;
  executedByUid: string;
  createdAt?: unknown;
  createdAtMs?: number;
}

export interface AIClassificationResult {
  category: string;
  priority: ComplaintPriority;
  reason: string;
  recommended_department: string;
  suggested_action: string;
}

export interface AIAnalyticsInsight {
  headline: string;
  summary: string;
  hotspots: Array<{
    location: string;
    category: string;
    count: number;
    riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
    recommendation: string;
  }>;
  preventiveActions: string[];
  workloadAdvisory: string;
}

export interface RecurringAlert {
  hostelBlock: string;
  roomNumber: string;
  category: string;
  occurrences: number;
  complaintNumbers: string[];
  recommendation: string;
}

export const SLA_HOURS_BY_PRIORITY: Record<ComplaintPriority, number> = {
  LOW: 48,
  MEDIUM: 24,
  HIGH: 12,
  CRITICAL: 2,
};

export const DEFAULT_CATEGORIES: Array<{
  id: string;
  name: string;
  department: string;
  defaultSlaHours: number;
  description: string;
}> = [
  { id: 'electrical', name: 'Electrical', department: 'Electrical Maintenance', defaultSlaHours: 12, description: 'Lights, fans, wall sockets, switches, circuit breakers, wiring' },
  { id: 'plumbing', name: 'Plumbing', department: 'Plumbing Maintenance', defaultSlaHours: 24, description: 'Leaking taps, washbasin drains, pipes, flush systems' },
  { id: 'internet-wifi', name: 'Internet/WiFi', department: 'Network Administration', defaultSlaHours: 12, description: 'Hostel WiFi access points, LAN ports, router outages' },
  { id: 'cleaning', name: 'Cleaning', department: 'Housekeeping & Cleaning', defaultSlaHours: 24, description: 'Corridor sanitation, room cleaning, garbage disposal' },
  { id: 'food-mess', name: 'Food/Mess', department: 'Mess Management', defaultSlaHours: 12, description: 'Dining hall hygiene, food quality, drinking water coolers' },
  { id: 'room-maintenance', name: 'Room Maintenance', department: 'Civil & Room Maintenance', defaultSlaHours: 48, description: 'Doors, locks, windows, ceiling seepage, wall plaster' },
  { id: 'furniture', name: 'Furniture', department: 'Carpentry & Furniture', defaultSlaHours: 48, description: 'Beds, study desks, chairs, cupboards, hinges' },
  { id: 'security', name: 'Security', department: 'Campus Security', defaultSlaHours: 2, description: 'Entry gates, CCTV cameras, ID access, emergency safety' },
  { id: 'bathroom', name: 'Bathroom', department: 'Plumbing Maintenance', defaultSlaHours: 12, description: 'Common washrooms, showers, geysers, floor drains' },
  { id: 'water-supply', name: 'Water Supply', department: 'Water Works & Utilities', defaultSlaHours: 6, description: 'Overhead tank supply, drinking water RO filters, pressure' },
  { id: 'laundry', name: 'Laundry', department: 'Facility Services', defaultSlaHours: 48, description: 'Washing machines, dryers, laundry room outlets' },
  { id: 'other', name: 'Other', department: 'General Hostel Administration', defaultSlaHours: 48, description: 'Miscellaneous hostel facility issues' },
];

export const DEFAULT_HOSTEL_BLOCKS: Array<{
  id: string;
  name: string;
  code: string;
  wardenName: string;
  totalFloors: number;
  totalRooms: number;
}> = [
  { id: 'block-a', name: 'A Block (North Wing)', code: 'A', wardenName: 'Dr. Rajesh Kulkarni', totalFloors: 4, totalRooms: 120 },
  { id: 'block-b', name: 'B Block (East Wing)', code: 'B', wardenName: 'Prof. Meera Deshmukh', totalFloors: 4, totalRooms: 120 },
  { id: 'block-c', name: 'C Block (West Wing)', code: 'C', wardenName: 'Dr. Sanjay Verma', totalFloors: 3, totalRooms: 90 },
  { id: 'block-d', name: 'D Block (PG Residence)', code: 'D', wardenName: 'Prof. Ananya Nair', totalFloors: 5, totalRooms: 150 },
];

export const DEFAULT_STAFF_ROSTER: Array<{
  id: string;
  name: string;
  department: string;
  specialty: string;
}> = [
  { id: 'staff-electrical-1', name: 'Ramesh Patil', department: 'Electrical Maintenance', specialty: 'Electrical' },
  { id: 'staff-plumbing-1', name: 'Suresh Jadhav', department: 'Plumbing Maintenance', specialty: 'Plumbing' },
  { id: 'staff-network-1', name: 'Vikram Sharma', department: 'Network Administration', specialty: 'Internet/WiFi' },
  { id: 'staff-cleaning-1', name: 'Kavita Pawar', department: 'Housekeeping & Cleaning', specialty: 'Cleaning' },
  { id: 'staff-mess-1', name: 'Mahesh Gupta', department: 'Mess Management', specialty: 'Food/Mess' },
  { id: 'staff-security-1', name: 'Inspector Dinesh Rao', department: 'Campus Security', specialty: 'Security' },
  { id: 'staff-civil-1', name: 'Prakash More', department: 'Civil & Room Maintenance', specialty: 'Room Maintenance' },
  { id: 'staff-water-1', name: 'Nitin Bhosale', department: 'Water Works & Utilities', specialty: 'Water Supply' },
];
