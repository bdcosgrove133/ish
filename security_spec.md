# Security Specification — iSH Web Terminal & Crypto Workbench

## Phase 0: Data Invariants & Access Boundaries

1. **Workspace Ownership Invariant**: Every top-level `/users/{userId}` document may only be read, created, updated, or deleted when `request.auth != null`, `request.auth.token.email_verified == true`, and `request.auth.uid == userId`, with `ownerId == request.auth.uid`.
2. **PII Split Isolation Invariant**: Personally identifiable fields (`email`, `displayName`, `photoURL`) reside strictly in `/users/{userId}/private/{docId}` (`docId == "profile"`) and are never exposed to blanket reads or list queries.
3. **Master Gate Subcollection Invariant**: Every record in `favorites`, `seeds`, `watchlist`, and `workspace_files` under `/users/{userId}/...` requires `ownerId == request.auth.uid == userId` and requires the parent `/users/{userId}` workspace document to exist on create/update/delete (or `existsAfter` during atomic onboarding batch).
4. **Validation Synchronicity Invariant**: Every string field enforces exact `.size()` bounds matching `firebase-blueprint.json`, every ID matches `^[a-zA-Z0-9_\-]+$` (`size() <= 128`), and every array enforces `.size() <= 100` plus first-element type validation.
5. **Immutable Audit Trail Invariant**: `ownerId`, `id`, and `createdAt` cannot be modified after creation (`incoming().ownerId == existing().ownerId`, `incoming().createdAt == existing().createdAt`), and `createdAt` / `updatedAt` must equal `request.time`.

## The "Dirty Dozen" Attack Payloads (Expected: PERMISSION_DENIED)

1. **Unauthenticated Write**: Writing `/users/alice/favorites/fav1` when `request.auth == null`.
2. **Unverified Email Bypass**: Authenticated user with `email_verified: false` attempting `create` on `/users/alice`.
3. **Cross-User Identity Spoofing**: Authenticated user `bob` creating `/users/alice/favorites/fav1` with `ownerId: "bob"` or `/users/bob/favorites/fav1` with `ownerId: "alice"`.
4. **Shadow Ghost Field Injection**: Sending extra unexpected key `{ ..., isAdmin: true }` to `/users/alice` or `/users/alice/favorites/fav1`.
5. **Path ID Poisoning**: Creating `/users/alice/favorites/invalid$path..id` or a 200-character document ID.
6. **Denial-of-Wallet Oversized String**: Creating a `workspace_files` doc with `content` length `40000` (> 32,768 limit) or `favorite` `command` length `5000` (> 4,000 limit).
7. **Unbounded Package Array Attack**: Sending `installedPackages` with 150 items or non-string element `[123]` to `/users/alice`.
8. **Type Confusion on Seed Record**: Setting `wordCount: "twelve"` or `encrypted: "yes"` on `/users/alice/seeds/seed1`.
9. **Client Timestamp Forgery**: Setting `createdAt` or `updatedAt` to a past static timestamp instead of `request.time`.
10. **Immutable Field Overwrite**: Updating `createdAt` or `ownerId` or `id` on an existing `watchlist` document.
11. **PII Blanket Read / Scrape**: User `bob` attempting `get` on `/users/alice/private/profile` or `list` on `/users/alice/private`.
12. **Blanket List Query Scraping**: User `bob` attempting `list` on `/users/alice/seeds` or `/users/alice/favorites`.
