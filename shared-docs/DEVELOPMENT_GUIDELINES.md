# HRIDAYA — Development & Integration Guidelines

> **Document Status:** Day 1 Baseline  
> **Timeline:** 15 Days | **Team Size:** 3 Developers

---

## 1. Repository Ownership & Boundaries

| Developer | Role | Owned Scope | Boundary Rule |
| :--- | :--- | :--- | :--- |
| **Developer 1** | Frontend Lead | `client/` | Owns React + TypeScript + Vite + Tailwind UI; does not modify `server/` |
| **Developer 2** | Backend Lead | `server/` | Owns Node.js + Express + TypeScript + Mongoose API; does not modify `client/` |
| **Developer 3** | Architecture, Core Logic & Integration Lead | `shared-docs/`, `README.md`, `.gitignore` | Coordinates architecture, contracts, workflows, matching specs, and test plans; does not independently implement `client/` or `server/` features |

---

## 2. Git Branching & Pull Request Policy

- **`main`:** Stable branch. Only verified, integrated code from `develop` is merged into `main`.
- **`develop`:** Daily integration branch. All feature and documentation pull requests target `develop`.
- **Feature Branches:**
  - `feature/frontend` — Reserved for Developer 1 (`client/`).
  - `feature/backend` — Reserved for Developer 2 (`server/`).
  - Documentation / integration branch (e.g., `docs/*` or `feature/shared-docs`) — Used by Developer 3 (`shared-docs/` & root integration docs).
- **Protected Branch Discipline:**
  - Never commit directly to `main`.
  - Never force-push or delete shared branches (`main`, `develop`, `feature/frontend`, `feature/backend`).
  - Do not merge or push across another developer's owned files without explicit coordination.

---

## 3. Daily Development & End-of-Day Integration Workflow

1. **Morning Sync:** Pull latest `develop` into your working branch before starting daily work.
2. **Parallel Development:** Work strictly within your owned directory and agreed contracts in `shared-docs/`.
3. **Local Testing Before Submission:** Every developer must test their own changes locally before opening a PR targeting `develop`.
4. **End-of-Day Integration (Mandatory):** Every evening, the team integrates approved PRs into `develop`, runs both `server/` (`:5000`) and `client/` (`:5173`) together, and verifies integration test cases in [TEST_CASES.md](TEST_CASES.md).

---

## 4. API & Schema Change Communication Protocol

- [API_CONTRACTS.md](API_CONTRACTS.md) and [DATABASE_DESIGN.md](DATABASE_DESIGN.md) are the single source of truth for cross-layer integration.
- **Any proposed API route change, payload change, or status enum update must be communicated to affected developers and documented in `shared-docs/` before implementation.**
- Proposed endpoints marked `PROPOSED — NOT IMPLEMENTED` must not be implemented with ad-hoc schemas without team alignment.

---

## 5. Security & Privacy Rules

- **No Secrets in Git:** Never commit `.env`, `.env.*`, MongoDB Atlas connection strings, JWT secrets, or third-party API keys. Only `.env.example` templates with placeholder values may be committed.
- **No Private Institution Documents:** Never commit real or test verification documents, PII, or private institution records to the repository.
- **No Unreviewed Security Bypasses:** Follow agreed authentication, validation (`Zod`), and RBAC rules.

---

## 6. Daily Pull Request (PR) Checklist

Every PR targeting `develop` must confirm all items below before merge:

- [ ] **Branch Target:** PR targets `develop` (not `main`).
- [ ] **Scope Discipline:** Changes stay within assigned ownership (`client/`, `server/`, or `shared-docs/`).
- [ ] **Contract Alignment:** Changes match [API_CONTRACTS.md](API_CONTRACTS.md), [DATABASE_DESIGN.md](DATABASE_DESIGN.md), and [WORKFLOWS.md](WORKFLOWS.md) (or include an agreed `shared-docs/` update).
- [ ] **Self-Tested:** Developer has built/run and tested their changes locally prior to submitting.
- [ ] **No Secrets:** `git diff` and `git status` verified free of `.env`, credentials, API keys, and private documents.
- [ ] **Clean Diff:** No `node_modules/`, `dist/`, `build/`, logs, or unintended IDE files included.
- [ ] **Communication:** Any API, port, or dependency changes are explicitly noted in the PR description for other developers.
