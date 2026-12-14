# Security Specification: Portal Digital PPL & KKN

## 1. Data Invariants
1. **Verified Authentication**: Every read and write operation requires `request.auth != null && request.auth.token.email_verified == true`.
2. **Student Reference Integrity**: Every `attendance` and `journal` document must reference an existing `/students/{studentId}` document (`exists(...)`), preventing orphaned records.
3. **GPS Radius Enforcement**: Every `attendance` write must have `0 <= distanceMeters <= 100`, matching the 100-meter school perimeter rule.
4. **Identity & Timestamp Integrity**:
   - `submittedByUid` / `createdByUid` must equal `request.auth.uid` on creation and cannot be reassigned on update.
   - `createdAt` must equal `request.time` on creation and is immutable on update.
   - `updatedAt` must equal `request.time` on creation and update.
5. **Journal State Machine & Privilege Separation**:
   - Students can only create journals with `status == "Menunggu"`, `score == 0`, `feedbackNote == ""`, and `reviewedByEmail == ""`.
   - Students cannot self-approve or alter `status`, `score`, `feedbackNote`, or `reviewedByEmail`.
   - Only verified Guru Pamong (`isAdmin()`) can transition a journal to `"Disetujui"` or `"Revisi"`, assign `score` (0–100), and add `feedbackNote`.
   - Once a journal is `"Disetujui"`, non-admin updates are strictly blocked; only `isAdmin()` can revise.
6. **No Shadow Fields / Resource Poisoning**:
   - All document IDs match `^[a-zA-Z0-9_-]+$` with length `<= 128`.
   - Every collection enforces `keys().hasAll(...)` and `keys().hasOnly(...)` on create and `diff(existing()).affectedKeys().hasOnly(...)` on update.
   - Every string field enforces strict `.size()` bounds.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: `request.auth == null` attempting `get` or `create` on `/students` or `/journals`.
2. **Unverified Email Spoof**: `request.auth.token.email == 'raffri.setiawan11@guru.smp.belajar.id'` with `email_verified == false`.
3. **Attendance Out-of-Radius Spoof**: Creating `/attendances/{id}` with `distanceMeters: 155.4`.
4. **Orphan Attendance/Journal**: Creating `/attendances/{id}` or `/journals/{id}` with non-existent `studentId: "fake_student_999"`.
5. **Identity Spoofing on Create**: Creating `/journals/{id}` with `submittedByUid: "other_user_uid"`.
6. **Student Self-Approval**: Student creating `/journals/{id}` with `status: "Disetujui"` and `score: 100`.
7. **Student Score Tampering on Update**: Student updating their own `/journals/{id}` `score` or `status`.
8. **Shadow Field Injection**: Creating `/students/{id}` with extra undocumented field `isAdmin: true`.
9. **ID Poisoning**: Creating `/students/bad$id..with..chars` or a 500-character document ID.
10. **Client Timestamp Forgery**: Creating `/journals/{id}` with backdated `createdAt` instead of `request.time`.
11. **Non-Admin Student Roster Mutation**: Non-admin user creating, modifying `teachingScore`, or deleting `/students/{id}`.
12. **Blanket List Scraping**: Non-admin user querying `/journals` without scoping to `submittedByUid == request.auth.uid`.
