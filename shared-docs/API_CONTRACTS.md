# HRIDAYA — API Contracts

> **Document Status:** Updated — Health, Authentication, Needs, Donations, Communities & Donor Workspace Verified  
> **Owner:** Developer 3 (Architecture, Core Logic & Integration Lead)

---

## 1. Service URLs & Base Path

| Service | URL |
| :--- | :--- |
| **Frontend URL** | `http://localhost:5173` |
| **Backend URL** | `http://localhost:5000` |
| **API Base URL** | `http://localhost:5000/api` |

All endpoint paths listed below (except when explicitly prefixed with `/api`) are relative to the API base URL `http://localhost:5000/api`.

---

## 2. Implemented Endpoints

### 2.1 System Health

#### `GET /api/health`

- **Full URL:** `http://localhost:5000/api/health`
- **Status:** **IMPLEMENTED & VERIFIED**
- **Authentication:** Public (none)
- **Purpose:** Verifies that the Express backend is running and reports live MongoDB Atlas connectivity status (`200` when connected, `503` when disconnected).

Expected response (`200 OK`):

```json
{
  "success": true,
  "message": "HRIDAYA API is running",
  "database": "Connected",
  "timestamp": "ISO_DATE"
}
```

---

### 2.2 Authentication (`IMPLEMENTED & VERIFIED`)

> **Prototype Session Note:** The frontend currently stores JWTs strictly in **React memory** (`AuthContext`). Browser page refresh clears the active session by design until persistent token storage is finalized. Google OAuth is **NOT IMPLEMENTED** (disabled `"Coming soon"` button in UI).

#### `POST /api/auth/register`

- **Full URL:** `http://localhost:5000/api/auth/register`
- **Status:** **IMPLEMENTED & VERIFIED**
- **Authentication:** Public (none)
- **Allowed Public Roles:**
  - `DONOR`
  - `COMMUNITY_REPRESENTATIVE`
  - `RESTAURANT_REPRESENTATIVE`
  - `INSTITUTION_REPRESENTATIVE`
- **Forbidden Public Registration Roles (Rejected with HTTP `400`):**
  - `ADMIN`
  - `VERIFICATION_OFFICER`

Request body:

```json
{
  "name": "Test Donor",
  "email": "donor@example.com",
  "phone": "9876543210",
  "password": "StrongPass123",
  "role": "DONOR"
}
```

Validation rules enforced:
- `name`: required, trimmed, `1–100` characters.
- `email`: required, trimmed, lowercased, valid email format, unique in MongoDB.
- `phone`: required, trimmed, Indian mobile format (`/^(?:\+91[\s-]?)?[6-9]\d{9}$/`).
- `password`: required, minimum `8` characters, at least one uppercase letter, one lowercase letter, and one digit; hashed with `bcryptjs` (`10` salt rounds).
- `role`: must be one of the 4 allowed public roles.

Expected response (`201 Created` — **does NOT issue a JWT**):

```json
{
  "success": true,
  "message": "Registration successful",
  "data": {
    "user": {
      "id": "user_id",
      "name": "Test Donor",
      "email": "donor@example.com",
      "role": "DONOR"
    }
  }
}
```

---

#### `POST /api/auth/login`

- **Full URL:** `http://localhost:5000/api/auth/login`
- **Status:** **IMPLEMENTED & VERIFIED**
- **Authentication:** Public (none)
- **Behaviour:** Verifies normalized email and `bcryptjs` password hash, rejects inactive accounts (`isActive: false`) with generic HTTP `401`, and signs a JWT using `JWT_SECRET` (minimum 32 chars) and `JWT_EXPIRES_IN` (default `'1d'`).

Request body:

```json
{
  "email": "donor@example.com",
  "password": "StrongPass123"
}
```

Expected response (`200 OK`):

```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "user": {
      "id": "user_id",
      "name": "Test Donor",
      "email": "donor@example.com",
      "role": "DONOR"
    },
    "token": "jwt_token"
  }
}
```

---

#### `GET /api/auth/me`

- **Full URL:** `http://localhost:5000/api/auth/me`
- **Status:** **IMPLEMENTED & VERIFIED**
- **Authentication:** Required (`Authorization: Bearer <JWT_TOKEN>`)
- **Behaviour:** `authenticate` middleware validates the Bearer JWT signature/expiration, queries MongoDB `User` (`role`, `isActive`), rejects missing or inactive users with HTTP `401`, and attaches the current database `id` and `role` to `req.user`. `GET /api/auth/me` returns safe user details excluding `passwordHash`.

Expected response (`200 OK`):

```json
{
  "success": true,
  "message": "User fetched successfully",
  "data": {
    "user": {
      "id": "user_id",
      "name": "Test Donor",
      "email": "donor@example.com",
      "role": "DONOR"
    }
  }
}
```

---

### 2.3 Authentication & Authorization Error Status Codes

| HTTP Status | Meaning | Frontend Session Behaviour |
| :---: | :--- | :--- |
| **`400`** | Invalid request payload, validation error, or forbidden public registration role (`ADMIN`, `VERIFICATION_OFFICER`) | Show inline/API validation message |
| **`401`** | Invalid credentials, missing/malformed/invalid/expired JWT, or inactive/deleted account | Clear in-memory `token` and `user` |
| **`403`** | Authenticated user lacks required role permission (`authorizeRoles`) or CORS origin denied | **Preserve** authenticated session; show permission error |
| **`404`** | Resource not found (need, community, donation, or unapproved institution) | Show not-found / error message |
| **`409`** | Duplicate email registration, duplicate active/pending community membership, or donation quantity exceeding remaining need | Show conflict message |
| **`500`** | Unexpected internal server error | Show safe generic server error |

---

### 2.4 Needs Discovery (`IMPLEMENTED & VERIFIED`)

#### `GET /api/needs`

- **Full URL:** `http://localhost:5000/api/needs`
- **Status:** **IMPLEMENTED & VERIFIED**
- **Authentication:** Public (none)
- **Purpose:** Lists eligible `OPEN` needs (`isActive: true`, `remainingQuantity > 0`) belonging exclusively to `APPROVED` and active institutions.
- **Query Parameters (all optional):** `category`, `urgency` (`LOW | MEDIUM | HIGH | CRITICAL`), `institutionType` (`ORPHANAGE | OLD_AGE_HOME`), `occasion` (`true | false`), `city`, `search`.

Expected response (`200 OK`):

```json
{
  "success": true,
  "message": "Needs fetched successfully",
  "data": {
    "needs": [
      {
        "id": "need_id",
        "title": "School Stationery & Notebooks",
        "category": "Education & Stationery",
        "institutionId": "institution_id",
        "institutionName": "Sunrise Children Home",
        "institutionType": "ORPHANAGE",
        "city": "Bengaluru",
        "area": "Indiranagar",
        "distanceKm": 2.4,
        "description": "Ruled notebooks, pens, pencils...",
        "urgency": "HIGH",
        "unit": "items",
        "requiredQuantity": 100,
        "remainingQuantity": 45,
        "status": "OPEN",
        "occasionTag": "Celebrate with Purpose",
        "occasionType": "Celebrate with Purpose",
        "createdAt": "ISO_DATE",
        "updatedAt": "ISO_DATE"
      }
    ]
  }
}
```

#### `GET /api/needs/:id`

- **Full URL:** `http://localhost:5000/api/needs/:id`
- **Status:** **IMPLEMENTED & VERIFIED**
- **Authentication:** Public (none)
- **Errors:** `400` on invalid ObjectId format; `404` when need is missing, inactive, or belongs to an unapproved/inactive institution.

---

### 2.5 Donations (`IMPLEMENTED & VERIFIED`)

All `/api/donations/*` endpoints require `Authorization: Bearer <JWT_TOKEN>` with role `DONOR` or `COMMUNITY_REPRESENTATIVE`. `donorId` is always derived from the verified JWT identity (`req.user.id`); any `donorId` supplied by the client is ignored.

#### `POST /api/donations`

- **Full URL:** `http://localhost:5000/api/donations`
- **Status:** **IMPLEMENTED & VERIFIED**
- **Authentication:** Required (`DONOR` | `COMMUNITY_REPRESENTATIVE`)
- **Transaction Safety:** Runs inside a MongoDB transaction (`session.withTransaction` when supported) with an atomic conditional update `{ _id: needId, isActive: true, status: 'OPEN', remainingQuantity: { $gte: quantity } }` -> `$inc: { remainingQuantity: -quantity }`. Transitions `status` to `'FULFILLED'` when `remainingQuantity` reaches `0`.

Request body:

```json
{
  "needId": "need_object_id",
  "quantity": 10,
  "contributionType": "INDIVIDUAL",
  "communityId": "optional_community_object_id_required_when_COMMUNITY",
  "note": "Optional delivery note"
}
```

*(Note: `donationType` is accepted as an alias for `contributionType`.)*

Expected response (`201 Created`):

```json
{
  "success": true,
  "message": "Donation submitted successfully",
  "data": {
    "donation": {
      "id": "donation_id",
      "donorId": "jwt_user_id",
      "needId": "need_id",
      "needTitle": "School Stationery & Notebooks",
      "category": "Education & Stationery",
      "institutionId": "institution_id",
      "institutionName": "Sunrise Children Home",
      "institutionAddress": "12th Main Road, Bengaluru",
      "quantity": 10,
      "unit": "items",
      "contributionType": "INDIVIDUAL",
      "donationType": "INDIVIDUAL",
      "actualDonorName": "Donor Name",
      "status": "SUBMITTED",
      "method": "DELIVER_BY_DONOR",
      "scheduledDateLabel": "Not scheduled yet",
      "submittedAtLabel": "09 Dec 2026"
    },
    "need": {
      "id": "need_id",
      "remainingQuantity": 35,
      "status": "OPEN"
    }
  }
}
```

Error responses:
- `400`: Invalid `needId`, non-integer/non-positive `quantity`, or missing `communityId` for `COMMUNITY`.
- `401`: Unauthenticated.
- `403`: Non-donor role, unapproved institution, or donor is not an `ACTIVE` member of the target community.
- `404`: Need or community not found.
- `409`: Need already `FULFILLED` or requested `quantity > remainingQuantity`.

#### `GET /api/donations/my`

- **Full URL:** `http://localhost:5000/api/donations/my`
- **Status:** **IMPLEMENTED & VERIFIED**
- **Authentication:** Required (`DONOR` | `COMMUNITY_REPRESENTATIVE`)
- **Behaviour:** Returns `{ success: true, data: { donations } }` for `req.user.id`, sorted newest first.

#### `GET /api/donations/:id`

- **Full URL:** `http://localhost:5000/api/donations/:id`
- **Status:** **IMPLEMENTED & VERIFIED**
- **Authentication:** Required (`DONOR` | `COMMUNITY_REPRESENTATIVE`)
- **Behaviour:** Returns `{ success: true, data: { donation } }` if caller is the donor or an `ACTIVE` member of the attributed community (`403` otherwise, `400` on invalid ID, `404` if not found).

#### `PATCH /api/donations/:id/delivery` & `PATCH /api/donations/:id/receipt`

- **Authentication:** Required (`DONOR` | `COMMUNITY_REPRESENTATIVE`, owner only)
- **Behaviour:** Updates delivery method/schedule (`method`, `scheduledDate`, `scheduledTimeSlot`) or marks receipt confirmed (`status: 'RECEIVED'`).

---

### 2.6 Communities (`IMPLEMENTED & VERIFIED`)

All `/api/communities/*` endpoints require `Authorization: Bearer <JWT_TOKEN>` with role `DONOR` or `COMMUNITY_REPRESENTATIVE`.

| Method | Path (under `/api`) | Purpose | Status Codes |
| :--- | :--- | :--- | :--- |
| `GET` | `/communities` | Discover active communities (optional `search`, `city`, `area` query params) | `200`, `401`, `403` |
| `GET` | `/communities/my` | List communities where authenticated user has a membership record | `200`, `401`, `403` |
| `GET` | `/communities/:id` | Retrieve community details, member permissions, and attributed donations | `200`, `400`, `401`, `403`, `404` |
| `POST` | `/communities` | Create a community (creator automatically `role: 'CREATOR'`, `status: 'ACTIVE'`) | `201`, `400`, `401`, `403` |
| `POST` | `/communities/:id/join` | Request membership (`status: 'PENDING'`; rejects duplicate `ACTIVE`/`PENDING` with `409`) | `200`, `400`, `401`, `403`, `404`, `409` |
| `PATCH` | `/communities/:id/members/:memberId` | Approve/reject/remove member (`ACTIVE` `CREATOR` or `ADMIN` only; `403` otherwise) | `200`, `400`, `401`, `403`, `404` |
| `GET` | `/communities/:id/donations` | List community-attributed donations including `donorId` and `actualDonorName` | `200`, `400`, `401`, `403`, `404` |

`POST /api/communities` request body:

```json
{
  "name": "Indiranagar Caring Neighbours",
  "area": "Indiranagar",
  "city": "Bengaluru",
  "description": "Neighbourhood residents coordinating verified institution support."
}
```

`PATCH /api/communities/:id/members/:memberId` request body:

```json
{
  "status": "ACTIVE",
  "role": "MEMBER"
}
```

---

### 2.7 Donor Workspace Endpoints (`/api/donor/*`)

Protected by `authenticate, authorizeRoles('DONOR')` for the integrated Donor Dashboard:
- `GET /api/donor/workspace` — Consolidated initial dashboard load (`onboarding`, `needs`, `institutions`, `communities`, `drives`, `donations`, `occasionRequests`).
- `GET /api/donor/onboarding`, `PUT /api/donor/onboarding`, `POST /api/donor/onboarding/skip`.
- `POST /api/donor/drives`, `PATCH /api/donor/drives/:id/inventory`, `PATCH /api/donor/drives/:id/pickup`, `PATCH /api/donor/drives/:id/complete`.
- `GET /api/donor/occasions`, `POST /api/donor/occasions`.
- Mirror routes for `/api/donor/needs`, `/api/donor/needs/:id`, `/api/donor/donations`, `/api/donor/donations/my`, `/api/donor/donations/:id`, `/api/donor/communities`, `/api/donor/communities/my`, `/api/donor/communities/:id`, `/api/donor/communities/:id/donations`.

---

## 3. Proposed Future Endpoints (NOT IMPLEMENTED)

> **IMPORTANT:** All endpoints in this section are **PROPOSED, NOT IMPLEMENTED**.  
> Request payloads, response schemas, query parameters, error codes, and authorization rules are intentionally **not defined here** and **must be formally agreed upon** by Developers 1, 2, and 3 before implementation begins.

### 3.1 Institution (`PROPOSED — NOT IMPLEMENTED`)

| Method | Path (under `/api`) | High-Level Purpose | Status |
| :--- | :--- | :--- | :--- |
| `POST` | `/institutions/register` | Submit institution onboarding details and verification documents | PROPOSED — NOT IMPLEMENTED |
| `GET` | `/institutions/me` | Retrieve the authenticated institution's profile and verification state | PROPOSED — NOT IMPLEMENTED |

### 3.2 Verification (`PROPOSED — NOT IMPLEMENTED`)

| Method | Path (under `/api`) | High-Level Purpose | Status |
| :--- | :--- | :--- | :--- |
| `GET` | `/verification/applications` | List institution verification applications for admin review | IMPLEMENTED under `/api/admin/institutions` |
| `POST` | `/verification/assign` | Assign a field verification officer to an institution application | IMPLEMENTED (`POST /api/admin/institutions/:id/assign-officer`) |
| `POST` | `/verification/inspection` | Submit physical inspection findings / report | Field-officer portal endpoint pending |
| `PATCH` | `/verification/:id/decision` | Record final admin approval or rejection decision | IMPLEMENTED (`PATCH /api/admin/institutions/:id/decision`) |

### 3.8 Admin Operations Portal (`/api/admin/*` — `IMPLEMENTED & VERIFIED`)

- **Authentication & Authorization:** Every endpoint under `/api/admin/*` enforces `authenticate` + `authorizeRoles('ADMIN')`.
- **Admin Portal Origin:** `ADMIN_PORTAL_URL` (default `http://localhost:5174`).

| Method | Path (under `/api/admin`) | Purpose |
| :--- | :--- | :--- |
| `GET` | `/overview` | Aggregated counts (`registeredUsers`, `verifiedInstitutions`, pending reviews, officers, needs, donations, food offers) and `recentActivities` |
| `GET` | `/institutions` | Institution applications hydrated with representative, private document endpoints, active officer assignment, generated inspection report, and verification history |
| `GET` | `/institutions/:id/documents/:docId` | Authenticated private binary stream for institution verification documents (`Cache-Control: private, no-store`) |
| `GET` | `/institutions/:id/inspection-report` | Fetch latest Field Officer report directly from `inspectionreports` (`reportCode`, `visitNumber`, `officerSnapshot`, `summaryCounts`, `overallOutcome`, `adminReviewStatus`, `overallSummary`, `commonFindings`/`categoryFindings`, `evidenceReferences`) |
| `GET` | `/inspections/evidence/:evidenceId` | Authenticated private binary stream for inspection evidence stored in `inspectionevidences` |
| `POST` | `/institutions/:id/assign-officer` | Assign active `VERIFICATION_OFFICER` (`{ officerId, scheduledVisitAt }`) |
| `PATCH` | `/institutions/:id/decision` | Record final Admin decision (`{ decision: APPROVED\|REJECTED\|CORRECTIONS_REQUIRED\|REINSPECTION_REQUESTED, remarks }`) |
| `GET` | `/restaurants` | Restaurant partner applications (`SUBMITTED`, `PENDING`, `UNDER_REVIEW`, `CORRECTIONS_REQUIRED`, `APPROVED`, `REJECTED`) with private KYC endpoints |
| `GET` | `/restaurants/:id/documents/:docId` | Authenticated private binary stream for FSSAI & owner identity documents |
| `PATCH` | `/restaurants/:id/decision` | Document-only Admin decision (`{ decision: APPROVED\|REJECTED\|CORRECTIONS_REQUIRED, remarks }`) |
| `GET` | `/field-officers` | List `VERIFICATION_OFFICER` users with assigned regions and active/completed inspection counts |
| `POST` | `/field-officers` | Provision a `VERIFICATION_OFFICER` account (`{ name, email, phone, password, assignedRegion }`) |
| `GET` | `/inspections` | List `InspectionAssignment` records with institution, officer, and linked report |
| `PATCH` | `/inspections/:id/reassign` | Reassign non-completed inspection (`{ officerId, scheduledAt }`) |
| `GET` | `/users` | Search/filter users by `role` and `search` (`passwordHash` never returned) |
| `PATCH` | `/users/:id/status` | Activate/deactivate non-admin users (`{ isActive }`; self-deactivation blocked with `400`) |
| `GET` | `/needs` | All institutional needs (`OPEN`, `FULFILLED`) |
| `GET` | `/donations` | All donor contributions (`INDIVIDUAL` / `COMMUNITY` with actual donor attribution) |
| `GET` | `/food-offers` | Restaurant surplus food offers |
| `GET` | `/complaints` | Operational complaints & disputes |
| `GET` | `/reports` | Verification statistics, 6-week donation trend, and Field Officer performance |

### 3.3 Needs (Institution Creation Only — Donor Discovery Implemented in Section 2.4)

| Method | Path (under `/api`) | High-Level Purpose | Status |
| :--- | :--- | :--- | :--- |
| `POST` | `/needs` | Create a new institutional need (approved institutions only) | PROPOSED — NOT IMPLEMENTED |
| `GET` | `/needs` | Browse published institutional needs | IMPLEMENTED (Section 2.4) |
| `GET` | `/needs/:id` | Retrieve details for a single need | IMPLEMENTED (Section 2.4) |

### 3.4 Donations (`IMPLEMENTED` — See Section 2.5)

| Method | Path (under `/api`) | High-Level Purpose | Status |
| :--- | :--- | :--- | :--- |
| `POST` | `/donations` | Submit a donor contribution toward an institutional need | IMPLEMENTED (Section 2.5) |
| `GET` | `/donations/my` | Retrieve donations submitted by the authenticated donor | IMPLEMENTED (Section 2.5) |
| `GET` | `/donations/:id` | Retrieve single donation details | IMPLEMENTED (Section 2.5) |

### 3.5 Food Offers (`PROPOSED — NOT IMPLEMENTED`)

| Method | Path (under `/api`) | High-Level Purpose | Status |
| :--- | :--- | :--- | :--- |
| `POST` | `/food-offers` | Publish a restaurant/hotel surplus-food offer | PROPOSED — NOT IMPLEMENTED |
| `GET` | `/food-offers` | List surplus-food offers | PROPOSED — NOT IMPLEMENTED |

### 3.6 Matching (`PROPOSED — NOT IMPLEMENTED`)

| Method | Path (under `/api`) | High-Level Purpose | Status |
| :--- | :--- | :--- | :--- |
| `GET` | `/matching/:offerId` | Retrieve explainable institutional match recommendations for a food offer | PROPOSED — NOT IMPLEMENTED |

### 3.7 Fulfilment (`PROPOSED — NOT IMPLEMENTED`)

| Method | Path (under `/api`) | High-Level Purpose | Status |
| :--- | :--- | :--- | :--- |
| `POST` | `/fulfilments` | Create a pickup/delivery/receipt tracking record | PROPOSED — NOT IMPLEMENTED |
| `PATCH` | `/fulfilments/:id/status` | Update fulfilment lifecycle status | PROPOSED — NOT IMPLEMENTED |

---

## 4. Contract Change Protocol

1. Neither `client/` nor `server/` may unilaterally change implemented contracts (`GET /api/health`, `/api/auth/*`) or introduce unreviewed endpoints without updating this document.
2. Before any proposed endpoint moves to implementation, its request/response contract, auth requirement, and error format must be reviewed and documented here first.
