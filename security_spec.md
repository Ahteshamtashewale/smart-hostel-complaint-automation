# Security Specification — Smart Hostel Complaint Automation System

## Data Invariants
1. **Identity Integrity**: A student may only create complaints where `studentUid == request.auth.uid`, and may never escalate their own `role` field in `/users/{userId}` to `ADMIN` or `STAFF`.
2. **PII Isolation**: `/users/{userId}` holds `email` and `phone`. Only the profile owner (`request.auth.uid == userId`) or a verified admin (`isAdmin()`) can `get` it. Non-PII maintenance staff assignment info is stored separately in `/staff_directory/{staffId}`.
3. **Master Gate on Subcollections**: `/complaints/{complaintId}/comments` and `/complaints/{complaintId}/history` always verify the parent complaint exists via `get()` and enforce that the actor is either the complaint's student owner, assigned staff member, or an admin.
4. **Terminal State Locking**: Once a complaint reaches `status == 'CLOSED'`, non-admin updates are strictly forbidden.
5. **Temporal Integrity & Immutability**: `createdAt` must equal `request.time` on creation and cannot be mutated on update; `updatedAt` must equal `request.time` on every mutation. `studentUid` and `complaintNumber` are immortal after creation.
6. **Secure List Queries**: `allow list` on `/complaints` and `/notifications` explicitly checks `resource.data` against `request.auth.uid` (or `isAdmin()` / `isStaff()` where scoped), preventing unauthorized collection scraping.
7. **Strict Key & Size Enforcement**: Every create/update validates allowed/required keys via `hasAll` + `hasOnly` / `affectedKeys().hasOnly(...)` and enforces explicit `.size()` caps on every string field and document ID (`isValidId`).

## The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Privilege Escalation on Registration**: Student creates `/users/{uid}` with `role: "ADMIN"`.
2. **Role Tampering on Update**: Student updates `/users/{uid}` setting `role: "STAFF"`.
3. **PII Cross-Read**: Student A calls `get('/users/studentB')` to harvest email/phone.
4. **Unverified Admin Email Spoof**: User with `email: "ahteshamtashewale@gmail.com"` and `email_verified: false` attempts admin read.
5. **Student Identity Spoofing**: Student A creates a complaint with `studentUid: "studentB"`.
6. **Shadow Field Injection**: Student creates a complaint containing an undeclared ghost key `isApprovedByWarden: true`.
7. **ID Poisoning**: Attacker creates `/complaints/` with a 500-character or special-character document ID.
8. **Value Poisoning on Update**: Student attempts to update `rating` to `"five"` (string) or `99` (out of range).
9. **Terminal State Bypass**: Student attempts to modify a complaint whose `status` is already `"CLOSED"`.
10. **Timestamp Spoofing**: Client submits a backdated `createdAt` instead of `request.time`.
11. **Orphaned Subcollection Write**: Attacker writes a comment under `/complaints/nonexistent_id/comments/c1`.
12. **Cross-Tenant Notification Scraping**: Student A lists `/notifications` without scoping to `recipientUid == request.auth.uid`.
