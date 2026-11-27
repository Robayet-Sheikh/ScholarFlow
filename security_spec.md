# ScholarFlow Security Specification (Phase 0)

## 1. Data Invariants
1. **PII Isolation**: User profile documents (`/users/{userId}`) contain email and personal boundary preferences and are readable/writable strictly by `request.auth.uid == userId`.
2. **Owner-Only Subcollections**: All `tasks`, `habits`, `focusLogs`, `notes`, and `groupMemberships` under `/users/{userId}` require `uid == request.auth.uid` and `userId == request.auth.uid`.
3. **Immutable Ownership & Creation Timestamps**: `uid`, `createdBy`, `fromUid`, and `createdAt` cannot be modified after creation. Server timestamp `request.time` is enforced on `createdAt` and `updatedAt`.
4. **Group Membership Gate**: Reading `/studyGroups/{groupId}` or `/studyGroups/{groupId}/members/{memberId}` requires the requester to be in `memberUids` of that group (bounded `<= 20`). Joining is only valid when adding oneself (`request.auth.uid` added to `memberUids`) while preserving existing members.
5. **Nudge Integrity & Anti-Spoofing**: An `AccountabilityNudge` can only be created when `fromUid == request.auth.uid`, and both `fromUid` and `toUid` are verified members of the parent `StudyGroup`. Only `toUid` can acknowledge a nudge (`acknowledged: true`).
6. **No Blanket List Scraping**: `/groupInvites` denies `list`; `/studyGroups` only allows `list` when `request.auth.uid in resource.data.memberUids`; `/nudges` only allows `list` when `resource.data.toUid == request.auth.uid || resource.data.fromUid == request.auth.uid`.

## 2. Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated read/write** on `/users/userA/tasks/t1`.
2. **Cross-user profile read (PII leak)** on `/users/userB` by `userA`.
3. **Owner UID spoofing** creating `/users/userA/tasks/t1` with `uid: "userB"`.
4. **Shadow field injection** on `/users/userA` with extra field `isAdmin: true`.
5. **ID poisoning** creating task with 300-character ID or invalid characters `../admin`.
6. **Client-forged timestamp** creating task with `createdAt` in the past instead of `request.time`.
7. **Immutable field mutation** updating `createdBy` or `createdAt` on `/studyGroups/g1`.
8. **Blanket group list scraping** querying `/studyGroups` without filtering by `memberUids`.
9. **Blanket invite list scraping** querying `/groupInvites` (`allow list: if false`).
10. **Non-member timer hijack** updating `timerStatus` on `/studyGroups/g1` by a user not in `memberUids`.
11. **Peer nudge spoofing** creating a nudge with `fromUid: "userB"` while signed in as `userA`.
12. **Type/size poisoning** setting `StudyNote.content` > 8000 chars or `weightagePercent` = 999.
