# Security Specification — Clarity Within Masterclass (`registrations`)

## 1. Data Invariants
1. **PII Isolation**: Every document in `/registrations/{registrationId}` contains PII (`name`, `whatsapp`, optional `email`). Unauthenticated visitors and non-admin signed-in users MUST NEVER be able to `get`, `list`, `update`, or `delete` any registration.
2. **Verified Host Admin Only**: Read (`get`, `list`) and `delete` operations are strictly limited to the verified host admin (`request.auth.token.email == 'humaira.b.co@gmail.com' && request.auth.token.email_verified == true`).
3. **Immutable Submissions**: Once created, registrations cannot be modified (`allow update: if false;`), eliminating all update-gap and privilege-escalation surfaces.
4. **Strict Schema & Bounds**: Public `create` requires all 7 fields (`name`, `whatsapp`, `email`, `focus`, `womenOnlyConfirmed`, `contactConsent`, `createdAt`) and forbids any shadow/extra fields (`hasOnly`). Every string enforces explicit `.size()` bounds and regex/allowlist matching synced verbatim with `firebase-blueprint.json`.
5. **Temporal Integrity**: `createdAt` MUST equal `request.time` (server timestamp), blocking backdated or future-dated entries.
6. **Path ID Hardening**: `registrationId` MUST match `^[a-zA-Z0-9_\-]+$` with length `1..128` on all single-document operations (`get`, `create`, `delete`).

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return `PERMISSION_DENIED`)
1. **Shadow Field Injection (Create)**: Valid fields + `"isAdmin": true` -> Rejected by `data.keys().hasOnly(...)`.
2. **Oversized Name DoS (Create)**: `name` with 500 characters -> Rejected by `data.name.size() <= 100`.
3. **Invalid WhatsApp Format (Create)**: `whatsapp: "abc-not-a-phone"` or 5 digits -> Rejected by `matches('^\\+?[0-9]{10,18}$')`.
4. **Malformed Email (Create)**: `email: "not-an-email"` -> Rejected by email regex check.
5. **Unapproved Focus Value (Create)**: `focus: "<script>alert(1)</script>"` -> Rejected by allowlist check.
6. **Unchecked Women-Only Gate (Create)**: `womenOnlyConfirmed: false` -> Rejected by `== true`.
7. **Unchecked Contact Consent (Create)**: `contactConsent: false` -> Rejected by `== true`.
8. **Spoofed Client Timestamp (Create)**: `createdAt: Timestamp(2020-01-01)` -> Rejected by `incoming().createdAt == request.time`.
9. **Path ID Poisoning (Create)**: `registrationId` of 200 chars or containing spaces/symbols -> Rejected by `isValidId(registrationId)`.
10. **PII Read Leak (Get / List)**: Unauthenticated user or non-host authenticated user (`attacker@gmail.com`) calling `get` or `list` on `/registrations` -> Rejected by `isAdmin()`.
11. **Unverified Admin Email Spoof (Get / List / Delete)**: Token with `email: "humaira.b.co@gmail.com"` and `email_verified: false` -> Rejected by `request.auth.token.email_verified == true`.
12. **Mutation / Update Bypass (Update)**: Any user (even admin) attempting `update` on `/registrations/{id}` -> Rejected by `allow update: if false;`.
