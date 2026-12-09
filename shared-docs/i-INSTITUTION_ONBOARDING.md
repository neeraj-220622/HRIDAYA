# HRIDAYA — Institution Onboarding Foundation Specification

> **Owner:** Developer 3 (Institution Workflow — Orphanages & Old-Age Homes)  
> **Scope:** Day 1 Institution Onboarding Foundation (`i-` isolated feature files)

---

## 1. Existing Models & Reusable Components

### Backend Reusable Assets
- **`User` model (`server/src/models/user.model.ts`):** Stores `name`, normalized `email`, `phone`, `role` (`INSTITUTION_REPRESENTATIVE`), and `isActive`.
- **`Institution` model (`server/src/models/institution.model.ts`):** Already models `name`, `institutionType` (`ORPHANAGE` | `OLD_AGE_HOME`), `description`, `contactEmail`, `contactPhone`, `address`, `location`, `representatives: Types.ObjectId[]` (refs `User`), `verificationStatus`, `isActive`, and timestamps.
- **Auth middleware (`server/src/middleware/auth.middleware.ts`):**
  - `authenticate`: validates Bearer JWT and queries MongoDB `User` (`role`, `isActive`) to set authoritative `req.user = { id, role }`.
  - `authorizeRoles('INSTITUTION_REPRESENTATIVE')`: restricts access to active institution representatives (`401` unauthenticated, `403` wrong role).
- **Error & async helpers (`server/src/middleware/error.middleware.ts`, `server/src/utils/asyncHandler.ts`):** Shared `AppError`, Zod `400` formatting, duplicate-key `409` handling, and `asyncHandler`.

### Frontend Reusable Assets
- **Auth state (`client/src/context/AuthContext.tsx`):** Exposes `user` (`id`, `name`, `email`, `role`), `isAuthenticated`, and `logout`.
- **Shared HTTP client (`client/src/services/api.ts`) & error parser (`client/src/services/auth.service.ts`):** Configured Axios instance (`VITE_API_URL`, Bearer `Authorization` header managed on login).
- **UI primitives & theme:** `Input`, `Button`, `Card` (`client/src/components/common/`), `ProtectedRoute` (`client/src/routes/ProtectedRoute.tsx`), and HRIDAYA design tokens in `client/src/index.css`.

---

## 2. Proposed Database Schema Additions (Pending Shared Model Approval)

> **Status:** `server/src/models/institution.model.ts` and `server/src/models/user.model.ts` were **NOT** modified yet to avoid parallel merge conflicts.

The following additive fields are needed on `server/src/models/institution.model.ts` to persist all Day 1 onboarding attributes:

| Field Path | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `registrationNumber` | `String` | Required, trimmed, uppercase/normalized, partial/unique index across active institutions |
| `residentCapacity` | `Number` | Required integer, min `1`, max `10000` |
| `address.district` | `String` | Required, trimmed (currently mapped to `address.city` until approved) |
| `representativeProfile.userId` | `ObjectId` (`ref: 'User'`) | Derived strictly from `req.user.id` |
| `representativeProfile.designation` | `String` | Required, trimmed (e.g., `"Trustee"`, `"Superintendent"`) |
| `representativeProfile.contactPhone` | `String` | Required, trimmed Indian mobile number |
| `submittedAt` | `Date` | Server timestamp set when `verificationStatus` transitions to `PENDING` |

Optionally on `User` (`AuthUser` safe DTO in `server/src/services/auth.service.ts` & `client/src/types/auth.ts`):
- Including optional `phone` in `SafeUserDto` / `AuthUser` would allow pre-filling the representative's registered phone number without re-entry.

---

## 3. API Contract (`PROPOSED FOR INTEGRATION`)

### `POST /api/institutions/register`
- **Auth:** Required (`Bearer <JWT>`)
- **Allowed Role:** `INSTITUTION_REPRESENTATIVE`
- **Ownership Rule:** Representative identity (`userId`, `fullName`, `email`, default `phone`) is resolved exclusively from `req.user.id` in MongoDB. Client-supplied `userId`, `representativeId`, `representatives`, or `verificationStatus` values (such as `APPROVED`) are rejected with HTTP `400`.
- **Status Rule:** Backend sets `verificationStatus: 'PENDING'` upon valid submission and blocks duplicate active applications (`PENDING`, `UNDER_REVIEW`, `APPROVED`) for the same representative with HTTP `409`.

#### Request Body
```json
{
  "name": "Asha Kiran Children Home",
  "institutionType": "ORPHANAGE",
  "registrationNumber": "REG/KA/2021/0042",
  "contactEmail": "office@ashakiran.org",
  "contactPhone": "9876543210",
  "description": "Residential care and education support for orphaned children.",
  "residentCapacity": 65,
  "address": {
    "street": "42 Gandhi Bazaar Main Road, Basavanagudi",
    "district": "Bengaluru Urban",
    "state": "Karnataka",
    "postalCode": "560004"
  },
  "representativeDesignation": "Managing Trustee",
  "representativeContactPhone": "9845012345"
}
```
*(Note: `description` and `representativeContactPhone` are optional in the request body; when omitted, `description` defaults to a structured institution summary and `representativeContactPhone` defaults to the authenticated user's `phone`.)*

#### Response (`201 Created`)
```json
{
  "success": true,
  "message": "Institution onboarding application submitted successfully",
  "data": {
    "institution": {
      "id": "institution_id",
      "name": "Asha Kiran Children Home",
      "institutionType": "ORPHANAGE",
      "registrationNumber": "REG/KA/2021/0042",
      "description": "Residential care and education support for orphaned children.",
      "contactEmail": "office@ashakiran.org",
      "contactPhone": "9876543210",
      "residentCapacity": 65,
      "address": {
        "street": "42 Gandhi Bazaar Main Road, Basavanagudi",
        "district": "Bengaluru Urban",
        "state": "Karnataka",
        "postalCode": "560004",
        "country": "India"
      },
      "representative": {
        "userId": "user_id",
        "fullName": "Priya Nair",
        "designation": "Managing Trustee",
        "email": "priya@ashakiran.org",
        "contactPhone": "9845012345"
      },
      "verificationStatus": "PENDING",
      "isActive": true,
      "createdAt": "ISO_DATE",
      "updatedAt": "ISO_DATE"
    }
  }
}
```

### `GET /api/institutions/me`
- **Auth:** Required (`Bearer <JWT>`)
- **Allowed Role:** `INSTITUTION_REPRESENTATIVE`
- **Response (`200 OK`):** Returns `{ success: true, message, data: { institution } }` (`institution` is `null` if no active application exists yet).

---

## 4. Integration Steps Needed Later (Blocked by Conflict-Avoidance Rules)
1. **Backend route mount (`server/src/app.ts`):**
   - Import `institutionRoutes` from `./features/institution/i-institution.routes` and mount `app.use('/api/institutions', institutionRoutes);`.
2. **Backend schema update (`server/src/models/institution.model.ts`):**
   - Add the fields listed in Section 2 once approved by team review.
3. **Backend test script (`server/package.json`):**
   - Append `tests/institution/i-institution.test.ts` to the `"test"` script when ready.
4. **Frontend route registration (`client/src/App.tsx`):**
   - Add a protected route under `<ProtectedRoute allowedRoles={['INSTITUTION_REPRESENTATIVE']} />` rendering `InstitutionOnboardingPage` (`client/src/features/institution/i-InstitutionOnboardingPage.tsx`), e.g. `/institution/onboarding`.
