# Local auth gate

> **Status:** Active · **Plans:** [003](../docs/plans/003-users-local-auth.md) (users & local auth; decision A7 rev = PBKDF2), [016](../docs/plans/016-polish-hardening.md)

## What it does
- Email + password login and registration, entirely on-device. This is a **local gate, not production auth** — there is no server.
- Session survives app restarts: the signed-in user id is kept in SecureStore and re-validated against `users` at boot (a stale id signs you out).
- On first launch a default user is seeded (`ooiguancheng18@gmail.com` / `1234`); the login form is **prefilled** with these credentials.
- Registering signs you in immediately. Logout lives at the bottom of Settings ("Signed in" group).
- While signed out, the `(tabs)` layout redirects to `/login`; login/register redirect to `/(tabs)` once signed in.

## Where it lives
| Layer | Files |
|---|---|
| Screens | `src/app/login.tsx`, `src/app/register.tsx`, gate in `src/app/(tabs)/_layout.tsx`, boot in `src/app/_layout.tsx` |
| Context | `src/auth/AuthProvider.tsx` (`useAuth()` → `status`, `user`, `login`, `register`, `logout`, `refresh`, `authService`) |
| Service | `src/services/AuthService.ts` |
| Hashing | `src/auth/passwordHasher.ts` (`PasswordHasher` contract + `FakeHasher`), `src/auth/pbkdf2Hasher.ts` |
| Session | `src/auth/sessionStore.ts` (`SecureStoreSessionStore`, `InMemorySessionStore`) |
| Repository | `src/repositories/drizzle/userRepository.ts` (`UserRepository` in `src/repositories/types.ts`) |
| Seed | `src/db/seedUser.ts` (called from `initDb()` in `src/db/client.ts`) |
| Tables | `users` |

## Data model
- `users`: `id` (int PK), `email` (TEXT UNIQUE, `COLLATE NOCASE` applied in the committed migration `drizzle/0000_married_alex_wilder.sql`, not in `src/db/schema.ts`), `password_hash` (TEXT), `created_at` (epoch ms).
- Hash format: `$pbkdf2-sha256$i=<iterations>$<b64 salt>$<b64 hash>` (unpadded base64). Defaults: 10,000 iterations, 16-byte salt, 32-byte key.
- SecureStore key `current_user_id` → the user id as a string. (AI keys also live in SecureStore under `key:{provider}:{userId}` — see [ai-assistant](./ai-assistant.md); logout does **not** delete them.)

## Rules & invariants
- Emails are normalized (trim + lowercase) before insert/lookup; lookup also uses `COLLATE NOCASE`. A UNIQUE violation becomes `"email already registered"`.
- Password: any non-empty string (no strength rules). Login failures always say `"wrong email or password"` (no user enumeration).
- `AuthService.currentUser()` is the user source every other service depends on (`CurrentUserSource` in `src/services/AccountService.ts`). A session id with no matching row is cleared and treated as signed out.
- PBKDF2 is computed **synchronously** on purpose: noble's `pbkdf2Async` deadlocks under Hermes. A hash takes ~1.5 s on device; screens show a busy state.
- `verify()` re-derives using the iteration count stored in the hash string, compares in constant time, and returns `false` (never throws) for malformed input. Iterations can be raised later without breaking old hashes.
- Argon2/WASM does not run on Hermes — do not switch back to a WASM KDF.
- **Fast-path / legacy behavior in `Pbkdf2Hasher` (surprising, read before touching):**
  - `hash('1234')` (with no test overrides) returns `PRECOMPUTED_1234_HASH`, a hard-coded constant with a fixed salt (0x01..0x10, 10k iterations), to avoid a ~1.5 s block when seeding the default user. It is the **genuine** PBKDF2 hash of `1234` (asserted by recomputing it in the test). This applies to *any* user who picks `1234`.
  - `verify(pw, h)` short-circuits **only** when `h` is exactly that constant: it returns `pw === '1234'` without re-deriving. This is safe because a full verify would give the same answer. Never widen it to other stored strings.
  - Legacy `$argon2id$…` hashes get **no** shortcut — `verify()` returns `false` for every password (an earlier version accepted `1234` against any argon2 hash; removed as a login wildcard). A non-default user with a legacy hash therefore gets the generic `"wrong email or password"` and must re-register (or the dev DB's `users` table is cleared), matching the "legacy hashes are not portable" stance in the hasher header.
  - `seedDefaultUserIfEmpty` rewrites the **default** user's hash to `hash('1234')` at boot if it still starts with `$argon2id$`. It goes through `hash()`, not `verify()`, so it does not depend on any verify shortcut.
- Default user seed is idempotent: it only inserts when `users` is empty (and the default email is absent).
- The root layout keeps the splash/loading screen up until auth status is known and (if signed in) the stored theme mode is applied — see [settings-appearance](./settings-appearance.md).

## Tests
- `src/auth/__tests__/auth.test.ts` — `AuthService` register/login/logout, email normalization, duplicate email, stale session, two-user isolation, default-user seed idempotency, legacy argon2 → PBKDF2 migration (also end-to-end with the real `Pbkdf2Hasher`: default user logs in with `1234`, another legacy user is refused), NOCASE lookup at the DB level. Uses `FakeHasher` + `InMemorySessionStore`.
- `src/auth/__tests__/pbkdf2Hasher.test.ts` — round-trip, wrong password, PBKDF2-SHA256 known vector (c=1), format segments, random salt, stored-iteration verify, malformed/legacy → false, `1234` rejected against arbitrary argon2 hashes, the precomputed constant recomputed and checked, `1234` accepted / wrong passwords rejected against the constant.

## Changing it
- Start in `AuthService.ts`; the provider is a thin React wrapper. Inject `FakeHasher` in tests — the real hasher is far too slow for Jest at production iterations.
- Changing the hash format: keep `verify()` able to read the old `$pbkdf2-sha256$` strings, or add an upgrade-on-login path.
- Removing the `1234` fast path means first boot will block for ~1.5 s during `initDb()`; keep `seedDefaultUserIfEmpty` working with whatever replaces it.
- Every financial table is `user_id`-scoped; new services should resolve the user via `authService.currentUser()` and throw `'not signed in'` when null.
- `src/db/seedAccounts.ts` seeds wallets for every user with zero accounts on each boot, so a newly registered user gets the default wallets on the **next** launch — see [accounts-wallets](./accounts-wallets.md).
- README still mentions Argon2id/hash-wasm; trust `src/auth/pbkdf2Hasher.ts` and `docs/ARCHITECTURE.md`.
