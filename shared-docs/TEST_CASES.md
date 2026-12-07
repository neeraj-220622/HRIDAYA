# HRIDAYA — Test Cases

> **Document Status:** Day 1 Integration Test Plan  
> **Execution Rule:** All test cases remain **`NOT TESTED`** until actual execution evidence (terminal logs, HTTP responses, browser output, or commit verification) is observed and recorded.

---

## Day 1 Integration Test Cases

| ID | Test Case | Preconditions | Verification Steps | Expected Result | Status | Evidence / Notes |
| :---: | :--- | :--- | :--- | :--- | :---: | :--- |
| **TC-01** | **Frontend starts on port 5173** | `client/` initialized by Developer 1 with Vite dev script and dependencies installed | Run frontend dev server from `client/` (`npm run dev`) | Vite dev server starts without errors and serves on `http://localhost:5173` | **NOT TESTED** | Pending Developer 1 `client/` setup |
| **TC-02** | **Backend starts on port 5000** | `server/` initialized by Developer 2 with valid `.env` and dependencies installed | Run backend dev server from `server/` (`npm run dev`) | Express server starts without errors and listens on `http://localhost:5000` | **NOT TESTED** | Pending Developer 2 `server/` setup |
| **TC-03** | **MongoDB Atlas connection succeeds** | Valid MongoDB Atlas `MONGODB_URI` configured in `server/.env` | Start backend server and inspect startup logs | Backend connects to MongoDB Atlas successfully and logs connection confirmation | **NOT TESTED** | Pending Developer 2 `server/` setup |
| **TC-04** | **`GET /api/health` returns HTTP 200** | Backend running on port 5000 with MongoDB Atlas connected | Send `GET http://localhost:5000/api/health` | Returns HTTP `200` with JSON: `{"success": true, "message": "HRIDAYA API is running", "database": "Connected", "timestamp": "<ISO_DATE>"}` | **NOT TESTED** | Pending Day 1 end-of-day integration |
| **TC-05** | **Frontend successfully calls backend** | Frontend running on `:5173` and backend running on `:5000` with CORS configured | Open `http://localhost:5173` and inspect network request to `http://localhost:5000/api/health` | Frontend completes API call with HTTP `200` and no CORS or network errors | **NOT TESTED** | Pending Day 1 end-of-day integration |
| **TC-06** | **Frontend displays accurate database status** | Frontend connected to running backend and MongoDB Atlas | Inspect UI health/status indicator on `http://localhost:5173` | UI accurately renders backend status and database status (`Connected`) matching `/api/health` | **NOT TESTED** | Pending Day 1 end-of-day integration |
| **TC-07** | **Backend does not start if MongoDB connection fails** | Invalid/unreachable `MONGODB_URI` in `server/.env` | Attempt to start backend server | Server fails startup cleanly, logs database connection error, and does not listen on port 5000 | **NOT TESTED** | Pending Developer 2 error-handling verification |
| **TC-08** | **Frontend shows a connection error if backend is unavailable** | Frontend running on `:5173`; backend stopped | Open `http://localhost:5173` and wait for health check request | Frontend displays a clear user-facing connection error state instead of crashing or showing `Connected` | **NOT TESTED** | Pending Developer 1 error-state verification |
| **TC-09** | **GitHub repository can be cloned** | Repository hosted at `https://github.com/Nikhil-220851/Hridaya.git` | Run `git clone https://github.com/Nikhil-220851/Hridaya.git` in a clean directory | Repository clones cleanly with expected directory/branch structure | **NOT TESTED** | Note: Local clone of `main` succeeded during Day 1 setup, full integration clone verification pending post-push |
| **TC-10** | **No environment secrets are committed** | `.gitignore` configured and commits pushed to repository | Inspect tracked files (`git ls-files`) and commit history for `.env`, credentials, keys, or private docs | Zero `.env` files (only `.env.example` allowed) and zero secrets or private documents in Git | **NOT TESTED** | Pending end-of-day integration audit |
