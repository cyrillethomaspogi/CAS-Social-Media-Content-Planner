# CAS Content Hub — Firestore Security Specification

## 1. Data Invariants
1. **Immutable Role & Identity Authority**: Client writes cannot alter `uid`, `email`, `role`, `isOwner`, `isAdmin`, `accountStatus`, `authorizationClaims`, `authProvider`, or `createdAt` on `/users/{userId}`. Only trusted backend Admin SDK transactions can bind the one-time Owner UID (`system_config/owner`), assign/revoke `'team_head'` roles, or update `accountStatus` / `authorizationClaims`.
2. **One-Time Owner Binding**: `/system_config/owner` is a server-only singleton (`allow write: if false` in Firestore rules). Once `John Lloyd Romero` completes the one-time Owner Claim, the UID is permanently bound in `system_config/owner` and Firebase Custom Claims (`{ role: 'owner', isOwner: true, isAdmin: true }`).
3. **Configurable Team Head Limit**: `/system_config/team_head_limit` (`allow write: if false` in Firestore rules) is configurable only by the verified Owner via `/api/admin/team-head-limit` and enforced atomically inside backend Firestore transactions during Team Head registration, promotion, and reactivation. The Owner never counts toward this limit.
4. **PII Isolation**: `/users/{userId}` contains `email` and `schoolId`. Reads and list queries on `/users` are strictly limited to the document owner (`request.auth.uid == userId`) or verified Team Head / Owner (`isStaffAdmin()`).
5. **Storage Separation**: `/contents/{contentId}` stores ONLY metadata, Google Docs references, Google Drive asset references, review history, and manual performance metrics.
6. **Atomic Idea Conversion**: Converting an `'Approved for Planning'` idea to `'Converted to Content'` must atomically reference a created `/contents/{contentId}` via `existsAfter()`.
7. **Immutable Audit Trail**: `/activity_logs/{logId}` entries enforce `actorUid == request.auth.uid`, server `createdAt == request.time`, and disallow all client updates or deletes.
8. **Workflow & Terminal State Protection**: Content marked `'Approved'` or `'Published'` cannot be modified by Team Members; only `isStaffAdmin()` (Team Head or Owner) can approve, request revisions, archive, record published metrics, or permanently delete archived entries.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Self-Role Escalation**: Team Member or Team Head updates `/users/{uid}` setting `role: 'owner'` or `role: 'team_head'`.
2. **Self-Claiming Protected Flags**: User sets `isOwner: true`, `isAdmin: true`, or `authorizationClaims` on `/users/{uid}` creation or update.
3. **Client Tampering with Account Status**: User or Team Head directly sets `accountStatus: 'Suspended'` or `'Active'` via client SDK instead of trusted backend route.
4. **Direct System Config Tampering**: User or Team Head writes `/system_config/owner` or `/system_config/team_head_limit` via client SDK.
5. **Blanket User Roster Scraping**: Team Member lists `collection(db, 'users')` without filtering to `uid == auth.uid`.
6. **Cross-Owner Content Tampering**: Team Member modifies another member's `/contents/{contentId}` where they are neither `ownerUid` nor in `assignedMemberUids`.
7. **Post-Approval Member Mutation**: Team Member updates `/contents/{contentId}` after `status` is `'Approved'` or `'Published'`.
8. **Self-Approving Content**: Team Member updates `/contents/{contentId}` directly to `status: 'Approved'` or `'Published'`.
9. **Arbitrary Google Doc URL Injection**: Client writes `googleDocUrl: 'https://evil.example.com/phish'`.
10. **Shadow Field Injection on Content**: Client writes `extraAdminBypass: true` on `/contents/{id}`.
11. **Spoofed Activity Log Actor**: Client writes `/activity_logs/{id}` with `actorUid: '{otherUid}'`.
12. **Non-Admin Category/Settings Mutation**: Team Member attempts to write `/categories/{id}`, `/workspace_settings/general`, or `/platform_settings/registration`.
