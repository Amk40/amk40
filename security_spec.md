# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Balance Immutability for Users**: Regular users can NEVER modify `balance`, `creditRef`, `exposure`, `vipLevel`, `status`, or `role` on `/users/{uid}`. Only a verified Admin (`isAdmin()`) can adjust balances.
2. **Pending-Only Financial Requests**: Users creating `/transactions/{txId}`, `/investments/{invId}`, or `/bets/{betId}` MUST set `uid == request.auth.uid`, initial status (`Pending` or `Active`), and `createdAt == request.time`.
3. **Withdrawal & Bet Solvency Guard**: Creating a withdrawal transaction or active bet requires `get(/databases/$(database)/documents/users/$(request.auth.uid)).data.balance >= amount` and `status == 'Active'`.
4. **Admin Separation**: Admin-only collections (`/admins`, `/auditLogs`, `/config`, `/banners`, `/notices`, `/products`, `/investmentPlans`, `/banks`) reject all writes from non-admin users, enforced server-side via `request.auth.token.email_verified == true`.
5. **Immutable Audit Trail**: `/auditLogs/{logId}` entries can only be created by `isAdmin()` with `createdAt == request.time`, and can never be updated or deleted.
6. **Terminal State Locking**: Once a `/transactions/{txId}` or `/investments/{invId}` or `/bets/{betId}` moves out of `Pending`/`Active`, no client can revert it.
7. **PII Isolation**: User profiles, transactions, statements, bets, investments, turnovers, recentlyPlayed, gameSessions, and eWallets are readable only by the document owner (`uid == request.auth.uid`) or `isAdmin()`. Blanket `list` by regular users is forbidden.
8. **Provider Secret Isolation**: Official Game Provider API keys and secrets are NEVER stored in Firestore or client bundles; they live strictly in backend `process.env` and are checked server-side on Express `/api/gaming/*` endpoints with Firebase ID token verification.
9. **No Fake Live/Demo Launches**: `/api/gaming/launch` blocks game launches unless provider `enabled == true`, `commercialLicenseVerified == true`, `officialApiApproved == true`, and server-side API credentials exist.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Self-Balance Escalation**: User updates `/users/{uid}` with `{ balance: 999999 }`.
2. **Account Registration Balance Spoof**: User creates `/users/{uid}` with `{ balance: 5000, role: 'user' }`.
3. **Self-Role Escalation**: User creates `/admins/{uid}` or updates `/users/{uid}` with `{ role: 'admin' }`.
4. **Pre-Approved Deposit Injection**: User creates `/transactions/{txId}` with `{ type: 'deposit', status: 'Completed', amount: 10000 }`.
5. **Other-User Transaction Forgery**: User A creates `/transactions/{txId}` with `{ uid: 'user-B-uid', status: 'Pending' }`.
6. **Unverified Email Admin Spoof**: Unauthenticated or `email_verified == false` token claiming admin email writes `/config/site`.
7. **Shadow Field Injection**: User creates `/transactions/{txId}` with extra ghost field `{ isVerified: true }`.
8. **Product Tampering by User**: Regular user updates `/products/{id}` to change `price: 0` or `active: false`.
9. **Audit Log Deletion / Tampering**: Even Admin or User attempts `update` or `delete` on `/auditLogs/{id}`.
10. **PII Scraping List Query**: Regular user attempts `list` on `/users` or `/transactions` without `uid == request.auth.uid`.
11. **Oversized ID / Resource Poisoning**: Client attempts write to `/products/<150-char-invalid-id>` or injects a >5000 char string.
12. **Client Timestamp Forgery**: User creates `/transactions/{txId}` with backdated `createdAt` instead of `request.time`.
