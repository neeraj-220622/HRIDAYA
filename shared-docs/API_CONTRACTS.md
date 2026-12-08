# HRIDAYA — API Contracts

> **Document Status:** Day 3 Baseline (Health & Authentication Verified)  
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
| **`409`** | Duplicate email registration | Show duplicate-email error |
| **`500`** | Unexpected internal server error | Show safe generic server error |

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
| `GET` | `/verification/applications` | List institution verification applications for admin review | PROPOSED — NOT IMPLEMENTED |
| `POST` | `/verification/assign` | Assign a field verification officer to an institution application | PROPOSED — NOT IMPLEMENTED |
| `POST` | `/verification/inspection` | Submit physical inspection findings / report | PROPOSED — NOT IMPLEMENTED |
| `PATCH` | `/verification/:id/decision` | Record final admin approval or rejection decision | PROPOSED — NOT IMPLEMENTED |

### 3.3 Needs (`PROPOSED — NOT IMPLEMENTED`)

| Method | Path (under `/api`) | High-Level Purpose | Status |
| :--- | :--- | :--- | :--- |
| `POST` | `/needs` | Create a new institutional need (approved institutions only) | PROPOSED — NOT IMPLEMENTED |
| `GET` | `/needs` | Browse published institutional needs | PROPOSED — NOT IMPLEMENTED |
| `GET` | `/needs/:id` | Retrieve details for a single need | PROPOSED — NOT IMPLEMENTED |

### 3.4 Donations (`PROPOSED — NOT IMPLEMENTED`)

| Method | Path (under `/api`) | High-Level Purpose | Status |
| :--- | :--- | :--- | :--- |
| `POST` | `/donations` | Submit a donor contribution toward an institutional need | PROPOSED — NOT IMPLEMENTED |
| `GET` | `/donations/my` | Retrieve donations submitted by the authenticated donor | PROPOSED — NOT IMPLEMENTED |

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
