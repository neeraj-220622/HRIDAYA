# HRIDAYA — API Contracts

> **Document Status:** Day 1 Baseline  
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

## 2. Day 1 Implemented Endpoint Scope

For **Day 1**, **only** the health check endpoint below is defined for implementation and integration testing (`server/` by Developer 2, consumed by `client/` by Developer 1):

### `GET /api/health`

- **Full URL:** `http://localhost:5000/api/health`
- **Status:** Day 1 Implementation Target (see [TEST_CASES.md](TEST_CASES.md) for verification status)
- **Authentication:** Public (none)
- **Purpose:** Verifies that the Express backend is running and reports live MongoDB Atlas connectivity status to the frontend.

#### Expected Response (`200 OK`)

```json
{
  "success": true,
  "message": "HRIDAYA API is running",
  "database": "Connected",
  "timestamp": "ISO_DATE"
}
```

#### Response Field Notes

- `success` (`boolean`): `true` when the API and database check succeed.
- `message` (`string`): Exact status banner `"HRIDAYA API is running"`.
- `database` (`string`): Database connection status (`"Connected"` when MongoDB Atlas is connected).
- `timestamp` (`string`): ISO 8601 timestamp (`"ISO_DATE"`, e.g., generated via `new Date().toISOString()`).

---

## 3. Proposed Future Endpoints (NOT IMPLEMENTED)

> **IMPORTANT:** All endpoints in this section are **PROPOSED, NOT IMPLEMENTED**.  
> Request payloads, response schemas, query parameters, error codes, and authorization rules are intentionally **not defined here** and **must be formally agreed upon** by Developers 1, 2, and 3 before implementation begins.

### 3.1 Authentication (`PROPOSED — NOT IMPLEMENTED`)

| Method | Path (under `/api`) | High-Level Purpose | Status |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Register a new platform user account | PROPOSED — NOT IMPLEMENTED |
| `POST` | `/auth/login` | Authenticate user and issue session token | PROPOSED — NOT IMPLEMENTED |

### 3.2 Institution (`PROPOSED — NOT IMPLEMENTED`)

| Method | Path (under `/api`) | High-Level Purpose | Status |
| :--- | :--- | :--- | :--- |
| `POST` | `/institutions/register` | Submit institution onboarding details and verification documents | PROPOSED — NOT IMPLEMENTED |
| `GET` | `/institutions/me` | Retrieve the authenticated institution's profile and verification state | PROPOSED — NOT IMPLEMENTED |

### 3.3 Verification (`PROPOSED — NOT IMPLEMENTED`)

| Method | Path (under `/api`) | High-Level Purpose | Status |
| :--- | :--- | :--- | :--- |
| `GET` | `/verification/applications` | List institution verification applications for admin review | PROPOSED — NOT IMPLEMENTED |
| `POST` | `/verification/assign` | Assign a field verification officer to an institution application | PROPOSED — NOT IMPLEMENTED |
| `POST` | `/verification/inspection` | Submit physical inspection findings / report | PROPOSED — NOT IMPLEMENTED |
| `PATCH` | `/verification/:id/decision` | Record final admin approval or rejection decision | PROPOSED — NOT IMPLEMENTED |

### 3.4 Needs (`PROPOSED — NOT IMPLEMENTED`)

| Method | Path (under `/api`) | High-Level Purpose | Status |
| :--- | :--- | :--- | :--- |
| `POST` | `/needs` | Create a new institutional need (approved institutions only) | PROPOSED — NOT IMPLEMENTED |
| `GET` | `/needs` | Browse published institutional needs | PROPOSED — NOT IMPLEMENTED |
| `GET` | `/needs/:id` | Retrieve details for a single need | PROPOSED — NOT IMPLEMENTED |

### 3.5 Donations (`PROPOSED — NOT IMPLEMENTED`)

| Method | Path (under `/api`) | High-Level Purpose | Status |
| :--- | :--- | :--- | :--- |
| `POST` | `/donations` | Submit a donor contribution toward an institutional need | PROPOSED — NOT IMPLEMENTED |
| `GET` | `/donations/my` | Retrieve donations submitted by the authenticated donor | PROPOSED — NOT IMPLEMENTED |

### 3.6 Food Offers (`PROPOSED — NOT IMPLEMENTED`)

| Method | Path (under `/api`) | High-Level Purpose | Status |
| :--- | :--- | :--- | :--- |
| `POST` | `/food-offers` | Publish a restaurant/hotel surplus-food offer | PROPOSED — NOT IMPLEMENTED |
| `GET` | `/food-offers` | List surplus-food offers | PROPOSED — NOT IMPLEMENTED |

### 3.7 Matching (`PROPOSED — NOT IMPLEMENTED`)

| Method | Path (under `/api`) | High-Level Purpose | Status |
| :--- | :--- | :--- | :--- |
| `GET` | `/matching/:offerId` | Retrieve explainable institutional match recommendations for a food offer | PROPOSED — NOT IMPLEMENTED |

### 3.8 Fulfilment (`PROPOSED — NOT IMPLEMENTED`)

| Method | Path (under `/api`) | High-Level Purpose | Status |
| :--- | :--- | :--- | :--- |
| `POST` | `/fulfilments` | Create a pickup/delivery/receipt tracking record | PROPOSED — NOT IMPLEMENTED |
| `PATCH` | `/fulfilments/:id/status` | Update fulfilment lifecycle status | PROPOSED — NOT IMPLEMENTED |

---

## 4. Contract Change Protocol

1. Neither `client/` nor `server/` may unilaterally change `GET /api/health` or introduce new API contracts without updating this document.
2. Before any proposed endpoint moves to implementation, its request/response contract, auth requirement, and error format must be reviewed and documented here first.
