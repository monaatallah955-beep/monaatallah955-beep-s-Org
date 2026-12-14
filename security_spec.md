# Security Specification — baseera Educational Platform

## 1. Data Invariants
1. **Identity Integrity**: Every user-owned document (`users/{uid}`, `leaderboard/{uid}`, `enrollments/{uid}_{courseId}`, `activities/{id}`, `inquiries/{id}`) must enforce `userId == request.auth.uid` on creation and immutability on update.
2. **RBAC Isolation**: Learners cannot self-assign `role: 'teacher'` in `users/{uid}` or create `teachers/{uid}` without providing a matching `accessCode` verified against `/config/teacherAuth` (which learners cannot read) or being the bootstrapped admin.
3. **PII Isolation**: `users/{uid}` containing `email` is readable only by the owner or verified teachers. `leaderboard/{uid}` stores only `displayName` and progress numbers—no email or private data.
4. **Course & Platform Integrity**: Only verified teachers (`isTeacher()`) can mutate `/config/platform` and `/courses/{courseId}`.
5. **Terminal State & Action Partitioning**: Once an `activities/{id}` document is graded (`status == 'graded'`), learners cannot modify it; only teachers can update `grade`, `teacherFeedback`, and `status`.
6. **Temporal Integrity**: All `createdAt` and `updatedAt` timestamps must equal `request.time`.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Role Escalation**: Learner sends `POST /users/{uid}` with `{ role: "teacher" }` without teacher registry.
2. **Shadow Field Injection**: Learner sends `POST /activities/{id}` with extra field `{ isVerified: true }`.
3. **ID Poisoning**: Client writes to `/courses/../../../etc` or >128 char doc ID.
4. **Unverified Admin Spoof**: Client with `email: "monaatallahsalem@gmail.com"` and `email_verified: false` tries to edit `/config/platform`.
5. **Cross-User Enrollment Tampering**: Learner A tries to update `/enrollments/{learnerB}_claude`.
6. **Unauthorized Grade Override**: Learner updates their own `/activities/{id}` setting `grade: 100, status: "graded"`.
7. **Post-Grade Edit**: Learner edits `notes` on an activity after `status == "graded"`.
8. **Teacher Code Leak**: Learner attempts `get /config/teacherAuth`.
9. **Teacher Registry Forgery**: Learner writes `/teachers/{uid}` with wrong `accessCode`.
10. **PII Blanket Read**: Learner A attempts `get /users/{learnerB}` or `list /users`.
11. **Backdated Timestamp**: Client creates `/inquiries/{id}` with a client-chosen past `createdAt`.
12. **Resource Exhaustion**: Client writes a 20KB `title` string into `/activities/{id}`.
