/**
 * Phase 0 Security Rules Test Matrix — Dirty Dozen Verification
 * Verifies static rule invariants against firestore.rules for all 12 adversarial scenarios.
 */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';

const rulesContent = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

test('Global default-deny catch-all rule exists at top of service block', () => {
  assert.match(rulesContent, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

test('All Dirty Dozen invariants are structurally enforced in firestore.rules', () => {
  // 1 & 2. Self-privilege escalation & role tampering blocked
  assert.match(rulesContent, /incoming\(\)\.role == 'STUDENT'/);
  assert.match(rulesContent, /incoming\(\)\.role == existing\(\)\.role/);

  // 3. PII isolation on /users/{userId}
  assert.match(rulesContent, /match \/users\/\{userId\}[\s\S]*?allow get: if isValidId\(userId\) && \(isOwner\(userId\) \|\| isAdmin\(\)\);/);

  // 4. Email spoofing prevented via email_verified == true
  assert.match(rulesContent, /request\.auth\.token\.email_verified == true/);

  // 5. Student identity spoofing blocked
  assert.match(rulesContent, /incoming\(\)\.studentUid == request\.auth\.uid/);

  // 6. Shadow field injection blocked with strict hasOnly()
  assert.match(rulesContent, /data\.keys\(\)\.hasOnly\(/);

  // 7. ID poisoning blocked via isValidId()
  assert.match(rulesContent, /function isValidId\(id\)/);

  // 8. Value poisoning blocked with isValidComplaint() wrapping update
  assert.match(rulesContent, /allow update: if isVerified\(\) &&\s*isValidId\(complaintId\) &&\s*isValidComplaint\(incoming\(\)\)/);

  // 9. Terminal state locking prevents updates after CLOSED
  assert.match(rulesContent, /existing\(\)\.status != 'CLOSED'/);

  // 10. Temporal integrity enforces server timestamps
  assert.match(rulesContent, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesContent, /incoming\(\)\.updatedAt == request\.time/);

  // 11. Orphaned subcollection writes blocked via parent exists()
  assert.match(rulesContent, /exists\(\/databases\/\$\(database\)\/documents\/complaints\/\$\(complaintId\)\)/);

  // 12. Notification list queries strictly scoped to recipientUid or Admin
  assert.match(rulesContent, /match \/notifications\/\{notificationId\}[\s\S]*?allow list: if isVerified\(\) &&\s*\(resource\.data\.recipientUid == request\.auth\.uid \|\| isAdmin\(\)\);/);
});
