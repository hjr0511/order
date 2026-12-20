# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants

1. **Identity Integrity**: Every user profile (`/users/{userId}`) is strictly private to `request.auth.uid == userId`. No blanket reads or cross-user PII exposure exist.
2. **Verified Writes**: All Firestore write operations (`create`, `update`, `delete`) require an authenticated Google account with `request.auth.token.email_verified == true`.
3. **Master Gate & Membership Sync**: Subcollections under `/rooms/{roomId}` (`menus`, `members`, `orders`) require parent room existence and active membership (`hostId` or `members/{uid}`).
4. **Atomic Join Consistency**: Joining a room requires atomically adding `request.auth.uid` to `rooms/{roomId}.memberIds` AND creating `rooms/{roomId}/members/{uid}` in the same batch (`existsAfter`/`getAfter`).
5. **No Self-Assigned Host Role**: A user creating `rooms/{roomId}/members/{uid}` can only set `role: "host"` if they are the parent room's `hostId`.
6. **Terminal State Locking**: Once a room reaches `status == "completed"`, no further updates to the room, menu, or member payment statuses are permitted.
7. **Order Lock Enforcement**: Creating, updating, or deleting drink orders under `rooms/{roomId}/orders/{orderId}` is only allowed while parent room `status == "open"`.
8. **Temporal Integrity**: `createdAt`/`joinedAt` must equal `request.time` on create and remain immutable; `updatedAt` must equal `request.time` on every write.
9. **Bounded Collections & Strings**: Every string field enforces strict `.size()` caps matching `firebase-blueprint.json`; every array enforces strict `.size() <= MAX` and element type checks.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)

1. **PII Cross-Read**: User B attempts `get` on `/users/userA`.
2. **Unverified Email Write**: User with `email_verified: false` attempts to create `/rooms/TEA123`.
3. **Shadow Field Injection**: Host creates `/rooms/TEA123` with extra ghost field `isAdmin: true`.
4. **Host Spoofing on Create**: User A attempts to create `/rooms/TEA123` with `hostId: "userB"`.
5. **Privilege Escalation (Self-Assigned Host)**: Member B attempts to create `/rooms/TEA123/members/userB` with `role: "host"`.
6. **Orphaned Order Creation**: Non-member User C attempts to create an order in `/rooms/TEA123/orders/ord1`.
7. **Post-Lock Order Injection**: Member attempts to add a drink order when parent room `status == "locked"`.
8. **Terminal State Mutation**: Host attempts to modify `deliveryFee` on a room with `status == "completed"`.
9. **Member Payment Confirmation Spoof**: Member attempts to update own `paymentStatus` to `"confirmed"` (only Host can confirm).
10. **Other User Order Tampering**: Member B attempts to delete or update Member A's drink order.
11. **ID Poisoning**: Attacker attempts to write `/rooms/bad..id$with/../../junk` or a 500-char ID.
12. **Client Timestamp Forgery / Value Poisoning**: User submits `createdAt: Timestamp(2020-01-01)` or `quantity: 99999` or a 5KB `note`.
