# HRIDAYA — Institution Onboarding & Private Document Upload Specification

> **Owner:** Developer 3 (Institution Workflow — Orphanages & Old-Age Homes)  
> **Scope:** 4-Step Institution Onboarding, Private Multipart Document Storage & Application Routing

---

## 1. Existing Models & Reusable Components

- **`User` model (`server/src/models/user.model.ts`):** Authoritative identity (`name`, `email`, `phone`, `role: 'INSTITUTION_REPRESENTATIVE'`, `isActive`).
- **`Institution` model (`server/src/models/institution.model.ts`):** Stores institution profile, partial unique `registrationNumber`, `residentCapacity`, `address` (`street`, `city`, `district`, `state`, `postalCode`, `country`), `representativeProfile`, `documents` metadata references, `declarationAccepted` / `declarationAcceptedAt`, `verificationStatus`, `verificationTracking` (`assignedOfficerId`, `assignedAt`, `visitStatus`, `appointmentDate`, `appointmentTime`, `visitCompletedAt`, `authorizedVisitNotes`, `internalReviewerNotes` with `select: false`, `inspectionReportSubmitted`, `inspectionReportSubmittedAt`, `decidedAt`), and `rejectionReason`.
- **`InstitutionDocument` model (`server/src/features/institution/i-institution-document.model.ts`):** Tracks private document ownership (`ownerUserId`), optional linked `institutionId`, `category`, sanitized `originalFileName`, hidden `storageKey` (`select: false`, stripped on JSON/object serialization), `storageDriver`, `mimeType`, `sizeBytes`, and `sha256`.

---

## 2. Private Document Upload & Storage Architecture

### Security & Validation Controls
- **Authentication & Authorization:** All upload, removal, and content endpoints require `authenticate`. Upload/delete require `INSTITUTION_REPRESENTATIVE`; content retrieval permits owner `INSTITUTION_REPRESENTATIVE`, `ADMIN`, or `VERIFICATION_OFFICER`.
- **Server-Side File Validation:** Enforces MIME type (`application/pdf`, `image/jpeg`, `image/png`), matching extension (`.pdf`, `.jpg`, `.jpeg`, `.png`), magic-byte signature verification (`%PDF-`, JPEG `FF D8 FF`, PNG `89 50 4E 47`), and strict 5 MB per-file limit (`5 * 1024 * 1024` bytes) during streaming.
- **Safe Storage Key Generation:** Files are written under server-generated UUID filenames (`<uuid>.<ext>`), preventing directory traversal and stripping untrusted client paths.
- **No Public Static Exposure:** Private storage (`INSTITUTION_PRIVATE_STORAGE_DIR` or `server/storage/private/institutions/`, excluded from `.gitignore`) is never mounted via `express.static`. Responses set `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`.
- **Production Storage Decision Pending:** Current storage uses local private filesystem via [i-institution-storage.ts](../server/src/features/institution/i-institution-storage.ts). Before multi-instance production deployment, swap this abstraction for encrypted private cloud object storage (e.g., S3 / GCS / R2).

---

## 3. API Endpoints (`MOUNTED AT /api/institutions`)

| Method | Path | Auth & Roles | Purpose |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/institutions/documents/upload` | JWT + `INSTITUTION_REPRESENTATIVE` | Multipart upload (`category`, `file`) saved to private storage |
| `GET` | `/api/institutions/documents/:documentId/content` | JWT + Owner or `ADMIN` / `VERIFICATION_OFFICER` | Authenticated binary preview/download stream |
| `DELETE` | `/api/institutions/documents/:documentId` | JWT + Owner `INSTITUTION_REPRESENTATIVE` | Delete unsubmitted uploaded document & private disk file |
| `POST` | `/api/institutions/register` | JWT + `INSTITUTION_REPRESENTATIVE` | Submit verified 4-step application (`documentIds`, `declarationAccepted: true`), forces `verificationStatus: 'PENDING'` |
| `GET` | `/api/institutions/me` | JWT + `INSTITUTION_REPRESENTATIVE` | Retrieve authenticated representative's institution record & status |
| `GET` | `/api/institutions/dashboard` | JWT + `INSTITUTION_REPRESENTATIVE` (`APPROVED` only) | Operational summary counts and recent institution-scoped requests/contributions (`403` if unapproved) |
| `POST` | `/api/institutions/needs` | JWT + `INSTITUTION_REPRESENTATIVE` (`APPROVED` only) | Create an institutional requirement (`fulfilledQuantity = 0`, `remainingQuantity = quantityRequired`, `status = 'ACTIVE'`) |
| `GET` | `/api/institutions/needs` | JWT + `INSTITUTION_REPRESENTATIVE` (`APPROVED` only) | List requirements owned by the authenticated institution with tab counts (`?status=`, `?category=`, `?urgency=`) |
| `GET` | `/api/institutions/needs/:needId` | JWT + `INSTITUTION_REPRESENTATIVE` (`APPROVED` & Owner only) | Fetch requirement details and institution-scoped contributions summary |
| `PATCH` | `/api/institutions/needs/:needId` | JWT + `INSTITUTION_REPRESENTATIVE` (`APPROVED` & Owner only) | Update editable requirement fields while enforcing `quantityRequired >= fulfilledQuantity` and open-status rules |
| `PATCH` | `/api/institutions/needs/:needId/close` | JWT + `INSTITUTION_REPRESENTATIVE` (`APPROVED` & Owner only) | Close an `ACTIVE` or `PARTIALLY_FULFILLED` requirement (`409` if already `FULFILLED` or `CLOSED`) |
| `PATCH` | `/api/institutions/me/visit/acknowledge` | JWT + `INSTITUTION_REPRESENTATIVE` (Owner only) | Acknowledge scheduled or rescheduled physical verification visit slot |
| `PATCH` | `/api/institutions/me/visit/reschedule` | JWT + `INSTITUTION_REPRESENTATIVE` (Owner only) | Request a reschedule for a non-completed physical verification visit |
| `GET` | `/api/verification/officers` | JWT + `ADMIN` | List active `VERIFICATION_OFFICER` accounts |
| `GET` | `/api/verification/applications` | JWT + `ADMIN` | Filter/search submitted institution verification applications |
| `POST` | `/api/verification/assign` | JWT + `ADMIN` | Assign an active `VERIFICATION_OFFICER` and set institution `UNDER_REVIEW` |
| `GET` | `/api/verification/assigned` | JWT + `VERIFICATION_OFFICER` | List only institutions assigned to the authenticated officer |
| `GET` | `/api/verification/applications/:institutionId` | JWT + `ADMIN` or assigned `VERIFICATION_OFFICER` | Inspect application details (`403` for unassigned officers) |
| `PATCH` | `/api/verification/applications/:institutionId/visit` | JWT + assigned `VERIFICATION_OFFICER` | Schedule or reschedule physical verification visit (`SCHEDULED` / `RESCHEDULED`) |
| `POST` | `/api/verification/inspection` | JWT + assigned `VERIFICATION_OFFICER` | Complete physical visit and submit inspection findings & recommendation |
| `PATCH` | `/api/verification/:institutionId/decision` | JWT + `ADMIN` | Record `APPROVED` (requires inspection report), `REJECTED`, or `REINSPECT` |
