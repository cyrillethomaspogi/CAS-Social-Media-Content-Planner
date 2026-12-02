# CAS Content Hub — Firestore Security Specification

## 1. Data Invariants
1. **Immutable Role & Identity Authority**: Users cannot alter `uid`, `email`, `role`, or `createdAt` on `/users/{userId}`. Team Heads can update authorized team member metadata (`program`, `section`, `teamPosition`, `accountStatus`) on `team_member` records, never escalate roles or create extra roles.
2. **PII Isolation**: `/users/{userId}` contains `email` and `schoolId`. Reads and list queries on `/users` are strictly limited to `isOwner(userId)` or `isTeamHead()`.
3. **Storage Separation**: `/contents/{contentId}` stores ONLY metadata, Google Docs references (`googleDocId`, `googleDocUrl`, `googleDocTitle`), Google Drive asset references (`driveAssets`), review history, and manual performance metrics—never full written caption bodies or base64 binaries.
4. **Atomic Idea Conversion**: Converting an `'Approved for Planning'` idea to `'Converted to Content'` must atomically reference a created `/contents/{contentId}` via `existsAfter()`.
5. **Immutable Audit Trail**: `/activity_logs/{logId}` entries enforce `actorUid == request.auth.uid`, server `createdAt == request.time`, and disallow all client updates or deletes.
6. **Workflow & Terminal State Protection**: Content marked `'Approved'` or `'Published'` cannot be modified by ordinary Team Members; only `isTeamHead()` can approve, request revisions, archive, record published metrics, or permanently delete archived entries.
7. **Strict Registration Toggle**: `/platform_settings/registration` (`teamHeadRegistrationOpen`) can only be modified by `isTeamHead()`. When `false`, new `team_head` registrations are rejected by Firestore rules and `server.ts`.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Self-Role Escalation**: Team Member updates `/users/{uid}` setting `role: 'team_head'`.
2. **Member Updating Another User's Status**: Team Member sets `accountStatus: 'Suspended'` on `/users/{otherUid}`.
3. **Blanket User Roster Scraping**: Team Member lists `collection(db, 'users')` without filtering to `uid == auth.uid`.
4. **Cross-Owner Content Tampering**: Team Member modifies another member's `/contents/{contentId}`.
5. **Post-Approval Member Mutation**: Team Member updates `/contents/{contentId}` after `status` is `'Approved'` or `'Published'`.
6. **Self-Approving Content**: Team Member updates `/contents/{contentId}` directly to `status: 'Approved'` or `'Published'`.
7. **Arbitrary Google Doc URL Injection**: Client writes `googleDocUrl: 'https://evil.example.com/phish'` (fails `^https://docs\\.google\\.com/.*$` regex).
8. **Shadow Field Injection on Content**: Client writes `extraAdminBypass: true` on `/contents/{id}` (fails `keys().hasOnly(...)`).
9. **Spoofed Activity Log Actor**: Client writes `/activity_logs/{id}` with `actorUid: '{otherUid}'` (fails `actorUid == request.auth.uid`).
10. **Activity Log Tampering**: User attempts to update or delete `/activity_logs/{id}` (`allow update, delete: if false`).
11. **Non-Head Category/Settings Mutation**: Team Member attempts to write `/categories/{id}` or `/workspace_settings/general` or `/platform_settings/registration`.
12. **Fake Notification Spoofing**: Team Member creates `/notifications/{id}` or edits `message` on their own notification (`affectedKeys().hasOnly(['read'])`).
