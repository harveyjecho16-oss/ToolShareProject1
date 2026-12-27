# ToolShare — Full-System Audit Report

**Date:** 2026-12-21
**Scope:** Read-only investigation of all major features
**Constraint:** No code changes made. All findings are read-only observations.

---

## Executive Summary

ToolShare is a vanilla-JS SPA with a Supabase/PostgreSQL backend. Phase 1 (pending requests) is complete and wired to Supabase. Phases 2–4 (approve/reject → real loans, confirm return, create request → Supabase) are NOT implemented. The authentication flow is partially wired but **Logout does not sign out**, leaving the Supabase session active. Multiple screens still read exclusively from the local mock `db` object instead of Supabase. Real Supabase UUIDs are compared against mock numeric IDs in several places, which will never match.

---

## Confirmed Bugs

### BUG-1: Logout does not sign out of Supabase (CRITICAL)

**File:** `app.js:248`
**Code:**
```js
function logout() { st.user = null; st.bell = false; myToolsLoading = false; go('login'); }
```

**Root cause:** `logout()` only clears local in-memory state. It never calls `window.authService.signOut()` (which exists at `authService.js:121`). The Supabase session cookie/token remains in `localStorage`, and `autoRefreshToken: true` keeps it alive.

**Evidence:** `authService.signOut()` is defined and exported to `window` (via `main.js:9`), but `logout()` does not invoke it. The `auth:change` listener at `app.js:1217` handles `SIGNED_OUT` events in `main.js`, but `logout()` never triggers one.

**Impact:** A user who clicks "Log out" can still be authenticated on the server. The next `getCurrentUser()` call will restore their session. Shared/public devices remain logged in.

**Fix needed:** Add `await window.authService.signOut()` before clearing local state, and reset `pendingRequests`, `myTools`, `db` mock state.

---

### BUG-2: `decide()` line 460 compares real UUIDs against mock numeric IDs (CRITICAL)

**File:** `app.js:460`
**Code:**
```js
const r = db.reqs.find(x => x.id == id);
```

**Root cause:** `id` is a real Supabase request UUID (from `requestsService.updateStatus(id, status)` at line 453). `db.reqs` contains mock records with numeric IDs (`id: 1` at `app.js:20`). `x.id == id` will always be `false` for real UUIDs.

**Impact:** After approving/rejecting, the mock `db.reqs` entry is never updated to the new status. The mock `db.tools` status flip at lines 464–468 never runs because `r` is always `null`. The mock loan creation at line 466 runs regardless (it's inside `if (ok && t)` but `t` is null since `r` is null, so actually it doesn't run — but line 466 itself is still dead mock code that must be removed).

**Evidence:** `app.js:453` calls `requestsService.updateStatus(id, status)` with a real UUID. `app.js:460` looks it up in `db.reqs` (numeric IDs). Mismatch guaranteed.

---

### BUG-3: `decide()` line 466 still creates a mock loan with numeric ID (CRITICAL)

**File:** `app.js:466`
**Code:**
```js
db.loans.push({ id: db.loans.length + 1, t: t.id, by: r.by, out: r.out, due: r.ret, back: null, cOut: $('co').value, cIn: null });
```

**Root cause:** After Supabase approves the request and `_createLoanFromRequest()` creates a real loan in Supabase, `decide()` still pushes a phantom mock loan into `db.loans` with a numeric ID. This record will never match the real Supabase loan UUID.

**Impact:** `db.loans` accumulates phantom records with numeric IDs. Screens that read `db.loans` (loans, ret, myreq, hist, adetail, report) will show these fake entries alongside (or instead of) real Supabase loans.

---

### BUG-4: `doRequest()` does not call Supabase (CRITICAL)

**File:** `app.js:442–450`
**Code:**
```js
db.reqs.push({ id: db.reqs.length + 1, t: t.id, by: st.user.name, out: o, ret: r, status: 'Pending' });
t.status = 'Requested';
```

**Root cause:** `doRequest()` writes exclusively to the local mock `db.reqs` with a numeric ID. It never calls `window.requestsService.create({ tool_id, borrow_date, return_date })`.

**Impact:** New borrow requests exist only in local memory. On refresh they are lost. The tool owner never sees them in the dashboard (which reads from `pendingRequests` loaded via `getMyToolRequests()`). No notification is sent to the tool owner.

---

### BUG-5: `doReturn()` is not async and not wired to Supabase (CRITICAL)

**File:** `app.js:506–511`
**Code:**
```js
function doReturn(id) {
  const l = db.loans.find(x => x.id == id);
  l.back = TODAY; l.cIn = $('ci').value; tool(l.t).status = 'Available'; tool(l.t).cond = l.cIn;
  done('Return recorded', ...);
}
```

**Root cause:** `doReturn()` is synchronous, uses `db.loans.find()` with numeric IDs, and never calls `window.loansService.recordReturn(id, condition_in)`.

**Impact:** Returns are recorded only in local mock state. The real Supabase loan row keeps `returned_at = NULL`, the tool stays marked `Borrowed`, and no borrower notification is sent. The `condition_in` value is read from `$('ci')` locally but never persisted to Supabase.

---

### BUG-6: `loans()` screen reads from mock `db.loans`, not Supabase (HIGH)

**File:** `app.js:1061–1062`
**Code:**
```js
db.loans.filter(l => !l.back).map(l => ... ${btn('Record return', `go('ret',${l.id})`)})
```

**Root cause:** The Active Loans screen iterates `db.loans` (mock, numeric IDs). It never calls `loansService.getMyToolLoans()`.

**Impact:** Active loans shown are mock data only. Real Supabase loans are invisible. The "Record return" button passes a numeric ID to `ret()`, which will never find a matching real loan.

---

### BUG-7: `ret()` screen reads from mock `db.loans` with numeric ID (HIGH)

**File:** `app.js:1064–1065`
**Code:**
```js
const l = db.loans.find(x => x.id == st.arg);
```

**Root cause:** `st.arg` comes from `go('ret', l.id)` where `l.id` is a numeric mock ID. The record-return flow is entirely mock-based.

**Impact:** Cannot record a real return. The condition-in dropdown value is never sent to `loansService.recordReturn()`.

---

### BUG-8: `myreq()` screen reads from mock `db.reqs` and `db.loans` (HIGH)

**File:** `app.js:967–969`
**Code:**
```js
db.reqs.filter(r => r.by === st.user.name)
db.loans.filter(l => l.by === st.user.name && !l.back)
```

**Root cause:** My Requests screen uses local mock arrays instead of `requestsService.getMyRequests()` and `loansService.getMyActiveLoans()`.

**Impact:** Borrower sees only mock requests/loans. Real requests and loans are invisible.

---

### BUG-9: `hist()` screen reads from mock `db.loans` (HIGH)

**File:** `app.js:972–976`
**Code:**
```js
const mine = st.user.role === 'Borrower', L = db.loans.filter(l => l.back && (!mine || l.by === st.user.name));
```

**Impact:** Transaction history shows mock data only. Real completed loans are invisible.

---

### BUG-10: `adetail()` screen reads from mock `db.loans` / `db.tools` (MEDIUM)

**File:** `app.js:1083`
**Code:**
```js
const l = db.loans.find(x => x.id == id);
```

**Impact:** Administrator transaction details show mock data only.

---

### BUG-11: `report()` screen reads from mock `db.loans` exclusively (MEDIUM)

**File:** `app.js:1087–1089`
**Code:**
```js
db.loans.filter(l => !l.back).length
```

**Impact:** Lending activity report reflects mock data, not real Supabase data.

---

### BUG-12: `detail()` screen reads from mock `db.tools` and `db.loans` (MEDIUM)

**File:** `app.js:955–964`
**Code:**
```js
const t = tool(st.arg), past = db.loans.filter(l => l.t === t.id && l.back);
```

**Impact:** Tool detail page shows mock tool data and mock past loans. `tool()` only searches `db.tools` (app.js:42), not Supabase.

---

### BUG-13: `loadMyTools()` does not clear `db.tools` before pushing (MEDIUM — duplicate risk)

**File:** `app.js:44–70`
**Code:**
```js
fetched.forEach(t => {
  if (!db.tools.find(x => x.id === t.id)) {
    db.tools.push(t);
  }
});
```

**Root cause:** Tools are appended to `db.tools` without clearing first. If `loadMyTools()` runs multiple times (e.g., on repeated auth:change events), the dedup check `!db.tools.find(x => x.id === t.id)` prevents exact duplicates but stale entries from a previous session persist if a tool was deleted in Supabase.

**Impact:** `db.tools` can accumulate stale entries. `tool(id)` lookups in `dash()`, `review()`, `detail()` may return stale data.

---

### BUG-14: `_createLoanFromRequest()` hardcodes `condition_out = 'Good'` (MEDIUM — security/data integrity)

**File:** `src/services/requestsService.js:193`
**Code:**
```js
condition_out: 'Good'
```

**Root cause:** The review screen lets the tool owner select a condition (`$('co').value` at `app.js:1043`), but `decide()` never sends it to Supabase. `_createLoanFromRequest()` ignores it and hardcodes 'Good'.

**Impact:** The condition selected by the tool owner during review is lost. The loan record always shows `condition_out = 'Good'` regardless of what was selected.

---

### BUG-15: Login blinking / session refresh loop (FIXED but verify)

**Files:** `app.js:1217–1232`, `src/main.js:27–43`
**Status:** Partially mitigated by `wasSignedIn` guard, `loginInProgress` flag, and `render()` redirect from login to `homeOf(role)`. The root cause (Supabase `autoRefreshToken: true` triggering repeated `onAuthStateChange` → `loadMyTools()` → token refresh → `onAuthStateChange`) is architectural and not fully eliminated.

---

## Suspected Bugs (unverified, read-only)

### SUSPECT-1: `decide()` line 466 mock loan creation may execute even when `r` is null

Since `r` is always null (BUG-2), `t` is null, so `if (ok && t)` is false and line 466 does not execute. However, if `db.reqs` ever contains a matching numeric ID (e.g., from a prior `doRequest()` mock push), the mock loan would be created alongside the real Supabase loan, causing duplicates.

### SUSPECT-2: `dash()` `activeLoans` from `db.loans` will be empty/wrong

`app.js:980`: `const activeLoans = db.loans.filter(l => !l.back);` — since real loans are never pushed to `db.loans` (line 466 dead code), this will always be 0 or show only stale mock entries.

### SUSPECT-3: `eqform()` edit path with real UUID

`app.js:1051`: `const t = st.arg ? tool(st.arg) : ...` — `tool()` only searches `db.tools`. If a tool was created via Supabase (UUID) and added to `db.tools` via `saveTool()` line 499, `tool()` would find it. But if `loadMyTools()` hasn't run, `db.tools` won't contain it.

### SUSPECT-4: `records()` screen mixes mock users with real tools/loans

`app.js:1073`: Uses hardcoded `users` array (app.js:6-11) for the Users tab, but `db.tools` and `db.loans` for Equipment/Transactions tabs. Inconsistent data sources.

### SUSPECT-5: `notesFor()` uses `db.notes` and `db.loans` (mock only)

`app.js:105–117`: Notifications bell shows mock data only. `notificationsService` (Supabase) exists but is never called by app.js.

---

## Security Risks

### SEC-1: `.env` checked into repository with real Supabase credentials (CRITICAL)

**File:** `.env`
**Content:**
```
VITE_SUPABASE_URL=https://ipvjgcowycjsokrxddwu.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_XLFPWmPjfedDxqfzcjdkTg_L0gVqiuM
```

**Risk:** The Supabase anon key is published to the frontend by design (that's expected for client-side Supabase), but checking `.env` into git exposes the project URL and key in version control. Anyone with repo access can enumerate the database via the anon key (subject to RLS). This key should be in `.gitignore` and injected at build time.

---

### SEC-2: Hardcoded demo users with plaintext passwords (CRITICAL)

**File:** `app.js:6–11`
**Code:**
```js
const users = [
  { name: 'Ben',   email: 'borrower@demo', pass: 'demo', role: 'Borrower' },
  { name: 'Maria', email: 'maria@demo',    pass: 'demo', role: 'Borrower' },
  { name: 'Olga',  email: 'owner@demo',    pass: 'demo', role: 'Tool Owner' },
  { name: 'Admin', email: 'admin@demo',    pass: 'demo', role: 'Administrator' }
];
```

**Risk:** Plaintext credentials committed to source code. These are mock/demo credentials but represent a security anti-pattern and could be confused with real accounts.

---

### SEC-3: `_createLoanFromRequest()` hardcodes `condition_out = 'Good'` (MEDIUM)

**File:** `src/services/requestsService.js:193`

**Risk:** The condition selected on the review screen is ignored. Data integrity issue — the loan record does not reflect the actual condition at lending time.

---

### SEC-4: `loansService.recordReturn()` relies on RLS only for ownership validation (MEDIUM)

**File:** `src/services/loansService.js:66–93`

**Risk:** `recordReturn()` updates any loan by ID. RLS policy "Owners can update loans for their tools" (schema.sql:266–273) restricts updates to tool owners, but there is no application-level check that the current user owns the tool. If RLS is misconfigured or bypassed, any authenticated user could record returns on any loan.

---

### SEC-5: No CSRF protection on state-changing operations (MEDIUM)

**Scope:** All Supabase mutations (`requestsService.create/updateStatus`, `loansService.recordReturn`, `toolsService.create/update`, `authService.signIn/signUp`)

**Risk:** The SPA makes cross-origin requests to Supabase with cookies/tokens. No CSRF tokens or `SameSite` cookie enforcement is visible. Supabase handles some of this at the platform level, but the application layer has no additional protection.

---

### SEC-6: `btn()` helper generates `onclick` without XSS escaping (MEDIUM)

**File:** `app.js:102`
**Code:**
```js
const btn = (label, fn, cls = '') => `<button class="${cls}" onclick="${fn}">${label}</button>`;
```

**Risk:** `label` is escaped nowhere. If `label` contains user-controlled data (e.g., tool names, borrower names), an attacker could inject HTML/JS via the `onclick` attribute. Most current uses pass static strings, but `esc()` is defined (app.js:95) and never used on `btn()` labels.

---

### SEC-7: `logout()` does not invalidate Supabase session (HIGH — same as BUG-1)

**File:** `app.js:248`

**Risk:** Session remains active after logout. On shared devices, the next user can simply navigate to the app and be automatically signed in as the previous user.

---

## Incomplete Integrations

| Feature | Service exists? | Wired in app.js? | Status |
|---------|----------------|------------------|--------|
| Authentication (signIn/signUp/signOut) | Yes | Partially (signIn wired, signOut NOT wired) | Phase 1 done; logout missing |
| Equipment (create/update/list) | Yes | Partially (saveTool wired, loadMyTools pushes mock) | Partial |
| Borrow requests (create) | Yes | NO (doRequest uses mock db) | Phase 4 pending |
| Borrow requests (approve/reject) | Yes | Partially (updateStatus called, but mock loan created) | Phase 2 pending |
| Active loans (list) | Yes | NO (loans() uses mock db) | Phase 3 pending |
| Confirm return | Yes | NO (doReturn uses mock db) | Phase 3 pending |
| Borrower requests (myreq) | Yes | NO (uses mock db) | Not wired |
| Loan history (hist) | Yes | NO (uses mock db) | Not wired |
| Notifications (bell) | Yes | NO (uses db.notes mock) | Not wired |
| Reports | Yes | NO (uses mock db) | Not wired |

---

## Prioritized Fixes

**P0 — Critical (blocks core functionality, security):**

1. **Fix `logout()`** (`app.js:248`): Call `await window.authService.signOut()`, reset `pendingRequests = []`, `myTools = []`, clear `db` mock state, then `go('login')`.

2. **Fix `decide()`** (`app.js:449–474`): Remove mock loan creation at line 466. After `updateStatus()` succeeds, call `loansService.getMyToolLoans()` and match the new loan by `request_id` to get the real loan UUID. Update `db.reqs` entry only if found (for UI consistency).

3. **Fix `doRequest()`** (`app.js:442–450`): Replace `db.reqs.push()` with `window.requestsService.create({ tool_id: t.id, borrow_date: o, return_date: r })`. On success, set tool status and redirect.

4. **Fix `doReturn()`** (`app.js:506–511`): Make `async`, call `window.loansService.recordReturn(id, $('ci').value)`, then redirect.

**P1 — High (feature gaps):**

5. **Wire `loans()` screen** (`app.js:1061–1062`): Use `loansService.getMyToolLoans()` instead of `db.loans`.

6. **Wire `ret()` screen** (`app.js:1064–1070`): Use `loansService.getById(id)` instead of `db.loans.find()`.

7. **Wire `myreq()` screen** (`app.js:967–969`): Use `requestsService.getMyRequests()` and `loansService.getMyActiveLoans()`.

8. **Wire `hist()` screen** (`app.js:972–976`): Use `loansService.getMyLoanHistory()` / `getMyToolLoanHistory()`.

**P2 — Medium (data integrity, UX):**

9. **Fix `_createLoanFromRequest()`** (`requestsService.js:193`): Accept `condition_out` parameter from the review screen instead of hardcoding 'Good'.

10. **Fix `loadMyTools()` duplicate/stale risk** (`app.js:44–70`): Clear `db.tools` before pushing, or replace with a fresh array.

11. **Fix `condition_out` not passed from review screen** (`app.js:466`): The `$('co').value` is read but never sent to Supabase.

12. **Wire notifications bell** (`app.js:105–117`): Use `notificationsService` instead of `db.notes`.

**P3 — Security (configuration):**

13. **Add `.env` to `.gitignore`** and remove from repository history.

14. **Remove hardcoded demo credentials** (`app.js:6–11`).

15. **Add XSS escaping to `btn()` labels** or validate inputs.

16. **Add application-level ownership check in `recordReturn()`** in addition to RLS.

---

## Evidence Index

| File | Key Lines | Relevance |
|------|-----------|-----------|
| `app.js` | 6–11 | Hardcoded demo users (SEC-2) |
| `app.js` | 12–27 | Mock `db` with numeric IDs |
| `app.js` | 42 | `tool()` only searches mock `db.tools` |
| `app.js` | 44–70 | `loadMyTools()` pushes without clearing (BUG-13) |
| `app.js` | 102 | `btn()` no XSS escaping (SEC-6) |
| `app.js` | 248 | `logout()` no `signOut()` (BUG-1, SEC-7) |
| `app.js` | 442–450 | `doRequest()` uses mock db (BUG-4) |
| `app.js` | 451–474 | `decide()` mock loan + numeric ID mismatch (BUG-2, BUG-3) |
| `app.js` | 466 | Mock loan creation (BUG-3) |
| `app.js` | 506–511 | `doReturn()` not async, no Supabase (BUG-5) |
| `app.js` | 955–964 | `detail()` uses mock db (BUG-12) |
| `app.js` | 967–969 | `myreq()` uses mock db (BUG-8) |
| `app.js` | 972–976 | `hist()` uses mock db (BUG-9) |
| `app.js` | 978–1034 | `dash()` uses mock `db.loans` for active loans (BUG-2 part) |
| `app.js` | 1036–1044 | `review()` uses `pendingRequests` (Phase 1 complete) |
| `app.js` | 1061–1062 | `loans()` uses mock db (BUG-6) |
| `app.js` | 1064–1070 | `ret()` uses mock db (BUG-7) |
| `app.js` | 1072–1077 | `records()` uses mock data (BUG-10) |
| `app.js` | 1087–1089 | `report()` uses mock db (BUG-11) |
| `app.js` | 1080–1084 | `adetail()` uses mock db (BUG-10) |
| `app.js` | 1190–1191 | Logout button inline `onclick="logout()"` |
| `app.js` | 1213–1215 | `askReturn`, `askApprove`, `askReject` exported to window |
| `app.js` | 1217–1232 | `auth:change` listener with `wasSignedIn` guard |
| `src/main.js` | 8–13 | Services exported to window |
| `src/main.js` | 27–43 | Auth state listener |
| `src/services/authService.js` | 121–124 | `signOut()` defined |
| `src/services/requestsService.js` | 97–120 | `updateStatus()` — returns `{ request, error }`, no loan UUID |
| `src/services/requestsService.js` | 184–205 | `_createLoanFromRequest()` — hardcodes `condition_out='Good'`, returns `{ error }` only |
| `src/services/requestsService.js` | 63–89 | `create()` — returns `{ request, error }` with UUID via `.select().single()` |
| `src/services/loansService.js` | 66–93 | `recordReturn(id, condition_in)` |
| `src/services/loansService.js` | 99–115 | `getMyToolLoans()` |
| `src/services/loansService.js` | 46–58 | `getById(id)` |
| `src/services/toolsService.js` | 131–142 | `getMyTools()` |
| `src/services/notificationsService.js` | 14–31 | `list()` — never called by app.js |
| `src/lib/supabaseClient.js` | 10–16 | `autoRefreshToken: true, persistSession: true` |
| `supabase/schema.sql` | 276–278 | Loans INSERT policy `WITH CHECK (true)` |
| `supabase/schema.sql` | 266–273 | Loans UPDATE policy (owner-only) |
| `.env` | 3–4 | Real Supabase credentials in repo (SEC-1) |
| `CLAUDE.md` | — | Project rules: no service keys in frontend, RLS, validate inputs, explain before implementing |

---

## Status

**No code changes have been made** during this audit. All findings above are read-only observations. Per the governing directive, no fix should be implemented until the user reviews this report and explicitly approves a specific fix.
