# HRIDAYA — Test Cases

> **Document Status:** Day 3 Integration Test Record  
> **Execution Rule:** Test cases are marked **`PASS`** or **`FAIL`** only with observed execution evidence; any browser or unexecuted checks remain **`NOT TESTED`** or **`BLOCKED`**.

---

## Day 1 Integration Test Cases

| ID | Test Case | Preconditions | Verification Steps | Expected Result | Status | Evidence / Notes |
| :---: | :--- | :--- | :--- | :--- | :---: | :--- |
| **TC-01** | **Frontend starts on port 5173** | `client/` dependencies installed | Run `npm run dev` in `client/` | Vite dev server starts and serves on `http://localhost:5173` | **PASS** | Vite v6.4.6 started cleanly (`Local: http://localhost:5173/`) during Day 1/2/3 runs |
| **TC-02** | **Backend starts on port 5000** | `server/` dependencies installed and `.env` configured | Run `npm run dev` in `server/` | Express server listens on `http://localhost:5000` | **PASS** | Observed `[Server] HRIDAYA backend listening on http://localhost:5000` |
| **TC-03** | **MongoDB Atlas connection succeeds** | Valid `MONGODB_URI` in `server/.env` | Start backend server and inspect logs | Backend connects to MongoDB Atlas (`hridaya_db`) | **PASS** | Observed `[Database] Connected to MongoDB Atlas (database: hridaya_db).` |
| **TC-04** | **`GET /api/health` returns HTTP 200** | Backend running on `:5000` with Atlas connected | Send `GET http://localhost:5000/api/health` | HTTP `200` with `success: true`, `database: "Connected"`, `timestamp` | **PASS** | Observed `200` with `{"success":true,"message":"HRIDAYA API is running","database":"Connected","timestamp":"..."}` and `ACAO: http://localhost:5173` |
| **TC-05** | **Frontend successfully calls backend** | `:5173` and `:5000` running | Open `http://localhost:5173/dev/health` in Chrome | Browser completes call with `200` | **NOT TESTED** | Blocked: Chrome DevTools unavailable (`DevToolsActivePort` ENOENT) |
| **TC-06** | **Frontend displays accurate database status** | `:5173` connected to `:5000` | Inspect `/dev/health` UI in Chrome | UI displays `Connected` matching `/api/health` | **NOT TESTED** | Blocked: Chrome DevTools unavailable (`DevToolsActivePort` ENOENT) |
| **TC-07** | **Backend does not start if MongoDB connection fails** | Unreachable `MONGODB_URI` | Attempt `node dist/server.js` with unreachable URI | Startup aborts with exit code `1` | **PASS** | Verified on Day 1 integration (`[Server] Startup aborted due to database connection failure.`) |
| **TC-08** | **Frontend shows a connection error if backend is unavailable** | `:5173` running, `:5000` stopped | Open `/dev/health` in Chrome | Displays connection error banner | **NOT TESTED** | Blocked: Chrome DevTools unavailable (`DevToolsActivePort` ENOENT) |
| **TC-09** | **GitHub repository can be cloned** | Hosted at `https://github.com/neeraj-220622/HRIDAYA.git` | `git clone` and `git fetch` checks | Clones cleanly | **PASS** | Cloned & fetched cleanly from `neeraj-220622/HRIDAYA.git` |
| **TC-10** | **No environment secrets are committed** | `.gitignore` configured | Inspect `git ls-files` for `.env` or secrets | Only `.env.example` tracked | **PASS** | `git ls-files` shows only `client/.env.example` & `server/.env.example`; `server/.env` & `client/.env` ignored |

---

## Day 3 Authentication Integration Test Cases (`integration/day3`)

| ID | Test Case | Expected Result | Status | Evidence / Notes |
| :---: | :--- | :--- | :---: | :--- |
| **TC-11** | **Backend unit suite & TypeScript build (`npm test` & `npm run build`)** | `tsc` passes and all 27 unit tests pass | **PASS** | `27/27` tests (`models.test.ts` + `auth.test.ts`) and `tsc` exited `0` |
| **TC-12** | **Frontend production build (`npm run build`)** | `tsc -b && vite build` exits `0` | **PASS** | `1673` modules transformed cleanly, `0` errors |
| **TC-13** | **Registration with all required fields (`POST /api/auth/register`)** | HTTP `201`, safe `data.user`, no JWT issued, `passwordHash` absent | **PASS** | Live Atlas E2E verified HTTP `201`, no `token`, no `passwordHash` |
| **TC-14** | **Duplicate email rejection (`POST /api/auth/register`)** | HTTP `409` Conflict | **PASS** | Live Atlas E2E verified HTTP `409` on duplicate email |
| **TC-15** | **Public role restrictions (`ADMIN`, `VERIFICATION_OFFICER`)** | Rejected with HTTP `400` | **PASS** | Live Atlas E2E verified HTTP `400` for both restricted roles |
| **TC-16** | **Valid login (`POST /api/auth/login`)** | HTTP `200`, returns `data.user` + JWT `data.token` | **PASS** | Live Atlas E2E verified HTTP `200` with JWT & safe user |
| **TC-17** | **Current user lookup (`GET /api/auth/me` with Bearer token)** | HTTP `200`, returns matching user, excludes `passwordHash` | **PASS** | Live Atlas E2E verified HTTP `200`, matching ID/email, no `passwordHash` |
| **TC-18** | **Invalid password login (`POST /api/auth/login`)** | Rejected with HTTP `401` | **PASS** | Live Atlas E2E verified HTTP `401` |
| **TC-19** | **Missing or invalid Bearer token (`GET /api/auth/me`)** | Rejected with HTTP `401` | **PASS** | Live Atlas E2E verified HTTP `401` for missing and malformed/invalid JWT |
| **TC-20** | **Current database role used by `authenticate` middleware** | DB role update reflected immediately despite older JWT claim | **PASS** | Live Atlas E2E updated test user role to `COMMUNITY_REPRESENTATIVE`; `/api/auth/me` returned updated role; `auth.test.ts` verified `authorizeRoles` uses DB role |
| **TC-21** | **Inactive & deleted user rejection (`authenticate` + `login`)** | Rejected with HTTP `401` | **PASS** | Live Atlas E2E verified `isActive: false` returns `401` on `/login` & `/me`, and deleted user returns `401` on `/me` (ephemeral user cleaned up) |
| **TC-22** | **Authorization `403` preserves frontend session (`AuthContext`)** | Backend `authorizeRoles` returns `403`; frontend `403` keeps session | **PASS (Backend unit) / NOT TESTED (Live UI)** | Verified in `auth.test.ts` (`403`) and `AuthContext.tsx` source; no `403`-gated business route exists in `app.ts` yet |
| **TC-23** | **Browser verification: `/`, `/register`, `/login`, `/dev/health`, in-place 3D flip** | UI renders, validates, flips, and authenticates cleanly without console errors | **NOT TESTED** | Blocked: Chrome DevTools unavailable (`DevToolsActivePort` ENOENT) |
| **TC-24** | **Responsive layout checks (`375px`, `768px`, `1440px`)** | Zero horizontal overflow and working mobile navigation | **NOT TESTED** | Blocked: Chrome DevTools unavailable (`DevToolsActivePort` ENOENT) |
