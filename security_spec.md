# CivicID Queue Security Specification

## Data Invariants
1. Zero raw phone numbers or email addresses are stored in public `tokens`, `counters`, `queueState`, or `announcements` collections. Only `maskedContact` and a 64-char SHA-256 `contactHash` are stored on tokens.
2. Newly created tokens must start with `status == 'waiting'`, `counterId == null`, `counterNumber == null`, `agentUid == null`, `recallCount == 0`, and `createdAt == request.time`.
3. Only verified Google-signed-in staff (`email_verified == true`) or the bootstrapped admin (`ashraff6119@gmail.com`) can claim/update counters, call/serve/complete tokens, or create announcement records.
4. `agents/{uid}` is strictly isolated to the owning user (`uid == request.auth.uid`) or an admin. Non-admins cannot self-assign `role: 'admin'`.
5. Terminal token states (`completed`, `noshow`, `cancelled`) are locked from further modification except by an admin.
6. Every string and array field enforces strict length/size bounds; `hasAll` and `hasOnly` enforce exact schemas on create, and `affectedKeys().hasOnly(...)` guards updates.

## Red Team Adversarial Payloads
1. Create token with `status: 'serving'` directly -> DENIED.
2. Create token with shadow field `isVip: true` -> DENIED.
3. Create token with invalid `tokenNumber: 'X-999'` or raw email in `maskedContact` > 40 chars -> DENIED.
4. Create token with backdated `createdAt` timestamp -> DENIED.
5. Unauthenticated attacker updates `counters/counter-1` -> DENIED.
6. Unauthenticated attacker calls/completes a token -> DENIED.
7. Non-admin agent creates `agents/{uid}` with `role: 'admin'` -> DENIED.
8. Non-admin agent reads another agent's `agents/{otherUid}` profile -> DENIED.
9. Staff attempts to modify a `completed` token status back to `waiting` -> DENIED.
10. Unverified email matching admin email attempts admin update -> DENIED.
11. Resource poisoning with 200-char document ID -> DENIED.
12. Unauthenticated attacker deletes any token or announcement -> DENIED.
