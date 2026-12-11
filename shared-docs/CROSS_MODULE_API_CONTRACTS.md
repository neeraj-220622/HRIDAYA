# HRIDAYA — Cross-Module API Contracts

All schemas, routes, roles, and error codes below reflect the actual integrated implementation on `integration/hridaya-all-modules` (`server/src/features/institution/`, `server/src/features/donor/`, `server/src/routes/`).

---

## 1. Institution Need Creation
- **Method & Route:** `POST /api/institutions/needs`
- **Role & Guard:** `INSTITUTION_REPRESENTATIVE` + linked `APPROVED` & `isActive` Institution.
- **Request Body (`i-need.validator.ts` `createNeedSchema` `.strict()`):**
  ```json
  {
    "title": "string (3-140 chars)",
    "category": "FOOD | CLOTHING | GROCERIES | MEDICINE | EDUCATION | HYGIENE | ESSENTIALS | CELEBRATE_WITH_PURPOSE",
    "itemName": "string (2-120 chars)",
    "description": "string (10-1500 chars)",
    "additionalDetails": "string (optional, <=1000 chars)",
    "quantityRequired": "number (1..100000, <=2 decimal places)",
    "unit": "kg | litres | packets | meals | sets | pieces | boxes | kits | units",
    "urgency": "HIGH | MEDIUM | LOW",
    "requiredByDate": "YYYY-MM-DD (today..+2 years UTC)"
  }
  ```
  *Forbidden client fields (rejected if supplied):* `institutionId`, `createdByUserId`, `fulfilledQuantity`, `remainingQuantity`, `status`, `approvalStatus`, `verificationStatus`, `closedAt`, `closedByUserId`, `createdAt`, `updatedAt`.
- **Success Response (`201`):** `{ "success": true, "message": "...", "data": { "need": { "id", "institutionId", "title", "category", "itemName", "description", "quantityRequired", "fulfilledQuantity": 0, "reservedQuantity": 0, "remainingQuantity", "unit", "urgency", "status": "ACTIVE", "requiredByDate", ... } } }`
- **Error Codes:** `400` validation error / forbidden field, `401` unauthenticated, `403` wrong role / unapproved or inactive institution.

---

## 2. Donor Need Discovery
- **Method & Route:** `GET /api/needs` (also `GET /api/needs/:id`, `GET /api/donor/needs`)
- **Role & Guard:** Public on `/api/needs`; `DONOR` on `/api/donor/needs`.
- **Query Params (`listNeedsQuerySchema`):** `category` (optional), `urgency` (optional), `search` (optional), `city` (optional).
- **Success Response (`200`):** Lists `NeedModel` (`needs` collection) documents whose status is `'ACTIVE'` or `'PARTIALLY_FULFILLED'` joined with an `APPROVED` and `isActive: true` `Institution`.
  ```json
  {
    "success": true,
    "data": {
      "needs": [
        {
          "id": "ObjectId",
          "title": "string",
          "category": "string",
          "institutionId": "ObjectId",
          "institutionName": "string",
          "institutionType": "ORPHANAGE | OLD_AGE_HOME",
          "city": "string",
          "area": "string",
          "distanceKm": 2.5,
          "description": "string",
          "urgency": "HIGH | MEDIUM | LOW",
          "unit": "string",
          "requiredQuantity": 40,
          "remainingQuantity": 25,
          "status": "OPEN | FULFILLED"
        }
      ]
    }
  }
  ```
  *Note:* `remainingQuantity` in Donor discovery represents **unallocated capacity** (`quantityRequired - fulfilledQuantity - reservedQuantity`). Raw `itemName` is stored in `needs` but mapped to `title` in Donor serialization.
- **Error Codes:** `400` invalid query, `404` for non-existent `:id`.

---

## 3. Donor Contribution Submission (Option A: `NEED_FULFILMENT` & Option B: `DIRECT_OFFER`)
- **Method & Route:** `POST /api/donations` (also `POST /api/donor/donations`), accepts `application/json` or `multipart/form-data` (when attaching optional photo on `DIRECT_OFFER`).
- **Role & Guard:** `DONOR`, `COMMUNITY_REPRESENTATIVE` (or `DONOR` on `/api/donor/*`).
- **Idempotency (`Idempotency-Key` header or `idempotencyKey` body field):**
  - Enforced server-side via unique partial index `{ donorId: 1, idempotencyKey: 1 }` on `donations` plus `E11000` race recovery.
  - When a client omits `Idempotency-Key`, backend derives an automatic 10-second deterministic fallback key from donor + workflow payload fingerprint to block double-click / simultaneous duplicate retries.
  - Duplicate submissions return HTTP **`200`** with `{ deduplicated: true }` and the original `donation` without creating extra records. (CORS `allowedHeaders` permits `Idempotency-Key`.)
- **Option A — `NEED_FULFILMENT` Request (`createDonationSchema`):**
  ```json
  {
    "donationKind": "NEED_FULFILMENT (default when omitted)",
    "needId": "ObjectId",
    "quantity": "integer >= 1",
    "contributionType": "INDIVIDUAL | COMMUNITY",
    "communityId": "ObjectId (required when contributionType === COMMUNITY)",
    "note": "string (optional, <=300 chars)",
    "idempotencyKey": "string (optional, header takes precedence)"
  }
  ```
- **Option B — `DIRECT_OFFER` Request (`multipart/form-data` or `application/json`):**
  ```json
  {
    "donationKind": "DIRECT_OFFER",
    "institutionId": "ObjectId (must reference APPROVED & isActive Institution)",
    "itemName": "string (2-120 chars)",
    "category": "FOOD | CLOTHING | GROCERIES | MEDICINE | EDUCATION | HYGIENE | ESSENTIALS | OTHER",
    "quantity": "integer >= 1",
    "unit": "kg | litres | packets | meals | sets | pieces | boxes | kits | units",
    "description": "string (10-500 chars)",
    "preferredDeliveryMethod": "DELIVER_BY_DONOR | PICKUP_BY_INSTITUTION",
    "contributionType": "INDIVIDUAL | COMMUNITY",
    "communityId": "ObjectId (required when contributionType === COMMUNITY)",
    "note": "string (optional, <=300 chars)",
    "photo": "optional JPG/PNG <=5 MB (magic-byte validated on multipart upload)"
  }
  ```
  *(Also accepts alias `donationType` normalized to `contributionType`; `needId` is forbidden on `DIRECT_OFFER`.)*
- **Business & Quantity Rule:**
  - `NEED_FULFILMENT`: Verifies `NeedModel` exists, Institution is `APPROVED` & `isActive`, and `quantity <= (quantityRequired - fulfilledQuantity - reservedQuantity)`. Creates canonical record in `donations` with `status: 'SUBMITTED'` without prematurely decrementing `Need` counts.
  - `DIRECT_OFFER`: Verifies target `Institution` is `APPROVED` (`verificationStatus: 'APPROVED'`) and `isActive: true`; rejects `PENDING`/`REJECTED`/`inactive` targets with HTTP `403`. Sets `needId: null` and does not touch `NeedModel`.
- **Success Response:** HTTP **`201`** on creation (`200` on idempotent replay) → `{ "success": true, "data": { "donation": { "id", "donationKind", "status": "SUBMITTED", "quantity", "needId", "institutionId", "itemName", "description", "preferredDeliveryMethod", "hasPhoto", "photoUrl", ... }, "need": "... | null", "deduplicated": "boolean" } }`
- **Error Codes:** `400` validation failure / unsupported photo type / capacity exceeded / non-open need, `401`, `403` wrong role / unapproved institution / inactive community membership, `404` need or institution not found, `409` concurrent capacity mismatch.

### 3b. Direct Offer Photo Retrieval
- **Method & Routes:** `GET /api/donations/:id/photo` (`DONOR`, `COMMUNITY_REPRESENTATIVE`, `INSTITUTION_REPRESENTATIVE`) and `GET /api/institutions/contributions/:contributionId/photo` (`INSTITUTION_REPRESENTATIVE`).
- **Access Guard:** Returns binary image (`200`) only to owning `donorId` or owning `APPROVED` & `isActive` `institutionId`; non-owners receive HTTP `403`.

---

## 4. Institution Contribution Listing
- **Method & Route:** `GET /api/institutions/contributions` (and `GET /api/institutions/contributions/:contributionId`)
- **Role & Guard:** `INSTITUTION_REPRESENTATIVE` (`APPROVED`, `isActive`), scoped strictly by `institutionId`.
- **Query Params (`listContributionsQuerySchema`):** `statusGroup` (`ALL | PENDING_REVIEW | ACCEPTED | REJECTED | IN_FULFILMENT | COMPLETED`), `source` (`INDIVIDUAL | COMMUNITY | RESTAURANT`), `donationKind` (`ALL | NEED_FULFILMENT | DIRECT_OFFER`).
- **Success Response (`200`):** Returns canonical `donations` records (`donationKind`, `itemName`, `category`, `description`, `preferredDeliveryMethod`, `hasPhoto`, `photoUrl`, `needId` nullable), enriched with linked `NeedModel` capacity snapshot when `needId` is present (`null` for `DIRECT_OFFER`).
- **Error Codes:** `400` invalid ID/query, `401`, `403` wrong institution owner or unapproved institution, `404` contribution not found.

---

## 5. Institution Contribution Acceptance
- **Method & Route:** `PATCH /api/institutions/contributions/:contributionId/accept`
- **Role & Guard:** `INSTITUTION_REPRESENTATIVE` (owning `APPROVED` & `isActive` institution).
- **Status Transition:** `SUBMITTED` → `ACCEPTED`
- **Atomic Capacity Reservation:**
  - `NEED_FULFILMENT`: Executes `NeedModel.findOneAndUpdate` verifying `status in ['ACTIVE', 'PARTIALLY_FULFILLED']` and `$expr: quantityRequired - (fulfilledQuantity + reservedQuantity) >= contribution.quantity`, incrementing `reservedQuantity` atomically via `$inc`. Releases reserved capacity if contribution status transition loses a concurrent race.
  - `DIRECT_OFFER`: Skips `NeedModel` reservation (`need: null`) and transitions contribution directly from `SUBMITTED` → `ACCEPTED`.
- **Success Response (`200`):** `{ "success": true, "data": { "contribution": { "status": "ACCEPTED", ... }, "need": { "reservedQuantity", "fulfilledQuantity", "remainingQuantity", ... } } }`
- **Error Codes:** `401`, `403` wrong role / wrong owning institution, `404` missing contribution, `409` non-`SUBMITTED` status or `INSUFFICIENT_CAPACITY` under concurrent/over-capacity requests.

---

## 6. Institution Contribution Rejection
- **Method & Route:** `PATCH /api/institutions/contributions/:contributionId/reject`
- **Role & Guard:** `INSTITUTION_REPRESENTATIVE` (owning `APPROVED` & `isActive` institution).
- **Request Body (`rejectContributionSchema` `.strict()`):**
  ```json
  {
    "rejectionReason": "string (5-400 chars)"
  }
  ```
- **Status Transition:** `SUBMITTED` → `REJECTED` (releases/never reserves `reservedQuantity`).
- **Success Response (`200`):** Updated contribution (`status: 'REJECTED'`, `rejectedAt`, `rejectionReason`).
- **Error Codes:** `400` missing/short `rejectionReason` or extra unknown fields, `401`, `403`, `404`, `409` invalid transition (e.g. non-`SUBMITTED`).

---

## 7. Donor Delivery / Pickup Scheduling
- **Method & Route:** `PATCH /api/donations/:id/delivery` (also `PATCH /api/donor/donations/:id/delivery`)
- **Role & Guard:** `DONOR`, `COMMUNITY_REPRESENTATIVE` (`donorId === req.user.id`).
- **Request Body (`scheduleDeliverySchema`):**
  ```json
  {
    "method": "DELIVER_BY_DONOR | PICKUP_BY_INSTITUTION",
    "scheduledDate": "string (non-empty)",
    "scheduledTimeSlot": "string (non-empty)"
  }
  ```
- **Status Transition:** `ACCEPTED` / `PICKUP_ARRANGED` → `PICKUP_ARRANGED` (blocked if `SUBMITTED` with `409`; updates both `scheduledDateLabel`/`scheduledTimeSlot` and nested `pickupDetails` for Institution visibility).
- **Success Response (`200`):** `{ "success": true, "data": { "donation": { "status": "PICKUP_ARRANGED", "method", "scheduledDateLabel", "scheduledTimeSlot", ... } } }`
- **Error Codes:** `400`, `401`, `403`, `404`, `409` (if `SUBMITTED`, `REJECTED`, `DELIVERED`, or already confirmed).

---

## 8. Institution Receipt Confirmation
- **Method & Route:** `PATCH /api/institutions/contributions/:contributionId/confirm-receipt`
- **Role & Guard:** `INSTITUTION_REPRESENTATIVE` (owning `APPROVED` & `isActive` institution).
- **Request Body (`confirmReceiptSchema` `.strict()`):**
  ```json
  {
    "receivedQuantity": "number (>0, <=100000, <=pledged quantity, <=2 decimal places)",
    "receiptNotes": "string (optional, <=400 chars)"
  }
  ```
- **Status Transition & Settlement:** `ACCEPTED` | `PICKUP_ARRANGED` | `DELIVERED` → `RECEIPT_CONFIRMED`.
  - `NEED_FULFILMENT`: Atomically releases pledged `reservedQuantity`, adds `receivedQuantity` to `fulfilledQuantity`, recalculates `remainingQuantity = max(0, quantityRequired - fulfilledQuantity)`, and updates `Need.status` to `PARTIALLY_FULFILLED` or `FULFILLED`.
  - `DIRECT_OFFER`: Records `receivedQuantity`, `receiptNotes`/`receiptRemarks`, `receiptConfirmedAt`, and transitions to `RECEIPT_CONFIRMED` with `need: null` without touching any `NeedModel` record.
- **Success Response (`200`):** `{ "success": true, "data": { "contribution": { "status": "RECEIPT_CONFIRMED", "receivedQuantity", "receiptConfirmedAt", ... }, "need": { ... } } }`
- **Donor Guard (`PATCH /api/donations/:id/receipt`):** Explicitly returns **`403`** (`Only the receiving institution can confirm physical receipt`) so Donors cannot self-confirm receipt.

---

## 9. Donor Contribution History & Details
- **Method & Route:** `GET /api/donations/my`, `GET /api/donations/:id` (also `/api/donor/donations*`)
- **Role & Guard:** `DONOR`, `COMMUNITY_REPRESENTATIVE` (`donorId === req.user.id`).
- **Success Response (`200`):** Returns contributions sorted newest-first or single contribution with canonical status (`SUBMITTED`, `ACCEPTED`, `REJECTED`, `PICKUP_ARRANGED`, `IN_TRANSIT`, `DELIVERED`, `RECEIPT_CONFIRMED`, `RECEIVED`, `CANCELLED`).
- **Error Codes:** `400` invalid ObjectId, `401`, `403` wrong role, `404` non-existent or non-owned donation.

---

## 10. Restaurant Registration, Login & Status
- **Traditional Signup:** `POST /api/auth/register/restaurant` (`multipart/form-data`, public)
  - Required fields (`traditionalRestaurantSignupSchema` + `uploadRestaurantDocuments`): `name`, `email`, `phone`, `password`, `restaurantName`, `businessType` (`Restaurant | Hotel Restaurant | Café | Bakery | Cloud Kitchen | Catering Service | Other`), `ownerName`, `ownerFullName`, `mobileNumber`, `numberOfOutlets` (`1`), `doorNumber`, `street`, `city`, `district`, `state`, `pinCode` (`^[1-9][0-9]{5}$`), `fssaiNumber` (14 digits), `fssaiCategory` (`Basic Registration | State Licence | Central Licence`), plus binary files `fssaiCertificate` and `ownerIdentityProof` (`.pdf`, `.jpg`, `.jpeg`, `.png`, `<=5 MB`, verified by magic-byte inspection).
  - Response (`201`): `{ "success": true, "data": { "user": { "role": "RESTAURANT_REPRESENTATIVE", ... }, "restaurant": { "applicationStatus": "SUBMITTED", ... } } }`. Automatically rolls back `User` and stored private files if DB creation fails.
- **Google Onboarding:** `POST /api/restaurants/onboarding` (`RESTAURANT_REPRESENTATIVE`, `multipart/form-data` with `restaurantDetailsSchema` + document files) → `201`, sets `applicationStatus: 'SUBMITTED'`. Returns `409` on duplicate onboarding.
- **Login & Auth Hydration:** `POST /api/auth/login`, `POST /api/auth/google`, `GET /api/auth/me` attach `user.restaurantApplicationStatus` for `RESTAURANT_REPRESENTATIVE` accounts.
- **Profile & Status Retrieval:** `GET /api/restaurants/me` (`RESTAURANT_REPRESENTATIVE`) → `200` `{ restaurant }` (or `404` if onboarding not yet submitted).

---

## 11. Restaurant Dashboard Authorization
- **Method & Route:** `GET /api/restaurants/dashboard-access`
- **Role & Guard:** `RESTAURANT_REPRESENTATIVE` + `requireApprovedRestaurant` (`server/src/middleware/restaurant.middleware.ts`).
- **Success Response (`200`):** `{ "success": true, "data": { "allowed": true, "restaurant": { ... } } }` when `applicationStatus === 'APPROVED'`.
- **Error Codes:** `401` unauthenticated, `403` wrong role or restaurant status is `SUBMITTED`, `PENDING_REVIEW`, `UNDER_REVIEW`, `CORRECTION_REQUIRED`, or `REJECTED` (or not onboarded).

---

## 12. Restaurant Food Offer, Eligibility & Matching APIs
- **Create Offer:** `POST /api/food-offers` (`RESTAURANT_REPRESENTATIVE` + `APPROVED`, supports JSON or `multipart/form-data` with optional JPG/PNG `photo`, idempotent via `Idempotency-Key` + 10s fallback key returning `200` on replay / `201` on creation).
  - Required fields (`createFoodOfferSchema`): `itemName` (`2-140`), `foodCategory` (`COOKED_MEALS | PACKED_FOOD | RAW_INGREDIENTS`), `quantity` (`> 0`), `unit` (`Meals | Kg | Packs`), `description` (`10-600`), `availableUntil` (future ISO timestamp), `storageType` (`HOT_HELD | REFRIGERATED | FROZEN | ROOM_TEMPERATURE | AMBIENT_SEALED`), optional `storageTemperatureCelsius` (required when storage is thermal), `preparedAt` (required when `COOKED_MEALS`), `sealedPackaging` (boolean), `markedUnsafe` (boolean), `pickupAddress` (`>= 5` chars; falls back to Restaurant address), `preferredDeliveryMethod` (`INSTITUTION_PICKUP | RESTAURANT_DELIVER`), optional `targetNeedId` / `targetInstitutionId`, `saveAsDraft`.
  - Runs explainable rule-based `evaluateFoodOfferEligibility(...)` on backend before matching. When publishing (`saveAsDraft: false`) fails eligibility, returns **`400`** (`FOOD_OFFER_INELIGIBLE`). Drafts with missing info persist as `DRAFT` with `PENDING_CHECK` or `INELIGIBLE` and never become `ELIGIBLE` or visible to institutions.
- **Own Offers & Lifecycle (Owning Approved Restaurant Only):**
  - `GET /api/food-offers/mine` → lists restaurant's offers with `eligibilityStatus`, `ineligibilityReasons`, `eligibilityRuleChecks`, `offerStatus`, `acceptedInstitutionName`, `pickupDetails`, `receiptConfirmedAt`.
  - `GET /api/food-offers/:offerId` & `GET /api/food-offers/:offerId/photo` → owning restaurant or authorized approved institution (`403` for other restaurants or unauthorized actors).
  - `PATCH /api/food-offers/:offerId` → edits draft/pre-acceptance offer and re-runs eligibility checks.
  - `POST /api/food-offers/:offerId/publish` → publishes an `ELIGIBLE` `DRAFT` (`400` if still ineligible).
  - `PATCH /api/food-offers/:offerId/cancel` → cancels pre-acceptance `DRAFT` / `PUBLISHED` / `REJECTED` offers (`409` once accepted).
  - `PATCH /api/food-offers/:offerId/delivery` → schedules/updates handover window (`ACCEPTED` | `PICKUP_SCHEDULED` → `PICKUP_SCHEDULED`).
- **Explainable Matching (`0.30D + 0.25U + 0.20Q + 0.25T`, No ML):**
  - `GET /api/food-offers/matching-needs` & `GET /api/food-offers/:offerId/matching-needs` (`400 FOOD_OFFER_INELIGIBLE` if `:offerId` is not `ELIGIBLE`).
  - `POST /api/food-offers/:offerId/submit-to-need` (`targetNeedId` / `targetInstitutionId`, approved institutions only).

---

## 13. Institution Food Offer Discovery, Acceptance & Receipt APIs
- **Routes (aliases mounted under `/api/institutions/food-offers*` & `/api/food-offers*`):**
  - `GET /api/institutions/food-offers` (or `GET /api/food-offers/available`): `INSTITUTION_REPRESENTATIVE` (`APPROVED`, `isActive`). Returns `availableOffers` (strictly `eligibilityStatus: 'ELIGIBLE'`, `offerStatus: 'PUBLISHED'`, `remainingQuantity > 0`, `availableUntil > now`) and `acceptedOffers` (`acceptedInstitutionId === institution._id`). Pending/inactive institutions receive `403`.
  - `PATCH /api/institutions/food-offers/:offerId/accept`: Atomic `FoodOffer.findOneAndUpdate` reserving quantity and storing `acceptedInstitutionId`. Any concurrent or duplicate acceptance returns **`409` (`OFFER_ALREADY_ALLOCATED`)**.
  - `PATCH /api/institutions/food-offers/:offerId/reject`: Records institution decline with `rejectionReason` (`5-400` chars).
  - `PATCH /api/institutions/food-offers/:offerId/pickup`: Owning accepting institution sets/updates `pickupDetails` (`PICKUP_SCHEDULED`).
  - `PATCH /api/institutions/food-offers/:offerId/confirm-receipt`: Owning accepting institution exclusively confirms physical receipt (`receivedQuantity <= acceptedQuantity`, optional `receiptNotes`) → `RECEIPT_CONFIRMED` (`403` for donors/restaurants/non-owning institutions).

---

## 14. Development-Only Testing Mode (`dev-test`)
- **Strict Guards:** Mounted on `/api/dev-test/*` ONLY when `NODE_ENV === 'development' && DEV_TEST_MODE === 'true'` and active MongoDB connection matches `DEV_TEST_DB_NAME` (defaults to `hridaya_test`; fails closed and refuses `hridaya_db`). Returns **`404`** when disabled and aborts server startup if `DEV_TEST_MODE=true` is configured in `production`.
- **Routes:**
  - `GET /api/dev-test/status` → returns `{ enabled, database, passwordConfigured, accounts }` with QA emails and verification states (never exposes passwords or secrets).
  - `POST /api/dev-test/seed` → idempotently seeds QA Donor (`ACTIVE`), QA Approved Institution (`APPROVED`), QA Approved Restaurant (`APPROVED`), QA Pending Institution (`PENDING`), and QA Submitted Restaurant (`SUBMITTED`) in `hridaya_test` using `DEV_TEST_PASSWORD` from local `server/.env`. All QA accounts authenticate through standard `POST /api/auth/login`.
