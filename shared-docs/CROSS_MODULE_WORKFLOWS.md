# HRIDAYA — Cross-Module Workflows

This document records the integrated end-to-end product workflows verified on `integration/hridaya-all-modules`, separating implemented shared workflows from unimplemented features inherited from source branches.

---

## 1. Implemented Donor ↔ Institution Contribution Workflows

### Central `+` Donor Giving Choice (`NewDonationModal`)
- Clicking the central `+` action (`Make a new donation`) in `/donor` opens `"How would you like to contribute?"` with two independent paths:
  - **Option A (`Fulfil an Existing Need`):** Commits quantities against published `ACTIVE` / `PARTIALLY_FULFILLED` institutional needs (`NEED_FULFILMENT`). When zero open needs exist, displays an informative empty notice with a direct fallback CTA to Option B.
  - **Option B (`Make a Direct Donation`):** Always enabled whenever at least one `APPROVED` & active institution exists, allowing item offers even when zero needs are published (`DIRECT_OFFER`).

### Option A — Need Fulfilment (`NEED_FULFILMENT`)

#### Step 1 — Institution Publishes Need
- **Actor:** Authenticated `INSTITUTION_REPRESENTATIVE` belonging to an `APPROVED` & `isActive` institution.
- **Path / API:** UI `/institution/requests/new` → `POST /api/institutions/needs`.
- **Outcome:** Inserts `Need` in canonical `needs` with `fulfilledQuantity = 0`, `reservedQuantity = 0`, `remainingQuantity = quantityRequired`, `status = ACTIVE`. Pending/unapproved institutions receive HTTP `403`.

#### Step 2 — Donor Discovers Need
- **Actor:** Public / `DONOR` / `COMMUNITY_REPRESENTATIVE`.
- **Path / API:** UI `/donor` (Home & Explore tabs) → `GET /api/needs`.
- **Outcome:** Queries canonical `needs` filtered strictly to `status in ['ACTIVE', 'PARTIALLY_FULFILLED']` and joined with `APPROVED` + `isActive: true` institutions. Unapproved or deactivated institutions' needs are hidden. Unallocated capacity is returned as `remainingQuantity`.

#### Step 3 — Donor Submits Contribution (Idempotent)
- **Actor:** Authenticated `DONOR` (or `COMMUNITY_REPRESENTATIVE`).
- **Path / API:** UI `NeedDetailPanel` or Choice Modal Option A → `POST /api/donations` (with `Idempotency-Key` header + backend deduplication).
- **Outcome:** Validates positive integer quantity against unallocated capacity (`quantityRequired - fulfilledQuantity - reservedQuantity`), inserts canonical `donations` document with `donationKind: 'NEED_FULFILMENT'` and `status = SUBMITTED`, leaves Need quantities unchanged pending Institution review, and optionally appends activity to `DonorCommunity`.

#### Step 4 — Institution Reviews: Accept or Reject
- **Actor:** Owning `INSTITUTION_REPRESENTATIVE` (`APPROVED`, `isActive`).
- **Path / API:** UI `/institution/donations` & `/institution/donations/:donationId` (`Need Fulfilments` filter badge) → `PATCH /api/institutions/contributions/:id/accept` or `.../reject`.
- **Outcomes:**
  - **Accept:** Atomically reserves pledged quantity in `Need.reservedQuantity` via conditional MongoDB update (`$expr`) and sets `status = ACCEPTED`. Concurrent over-capacity requests fail atomically with HTTP `409`. Donor immediately sees `ACCEPTED`.
  - **Reject:** Requires `rejectionReason` (5–400 chars), transitions `SUBMITTED` → `REJECTED`, stores reason visible to Donor, and leaves `Need.reservedQuantity` unaffected.

#### Step 5 — Pickup / Delivery Coordination
- **Actor:** Contributing `DONOR` (or owning Institution recording delivery).
- **Path / API:** UI `/donor` Giving section → `PATCH /api/donations/:id/delivery` (Donor) or `PATCH /api/institutions/contributions/:id/delivery` (Institution).
- **Outcome:** Donor sets delivery method (`DELIVER_BY_DONOR` or `PICKUP_BY_INSTITUTION`), `scheduledDate`, and `scheduledTimeSlot`; status transitions `ACCEPTED` → `PICKUP_ARRANGED` and updates `pickupDetails` visible on Institution's contribution detail view. Attempting to schedule while `SUBMITTED` is blocked (`409`).

#### Step 6 — Institution Confirms Physical Receipt & Donor Views Completion
- **Actor:** Owning `INSTITUTION_REPRESENTATIVE` (exclusively — Donor attempts on `PATCH /api/donations/:id/receipt` are blocked with HTTP `403`).
- **Path / API:** UI `/institution/donations/:donationId` (`Confirm Physical Receipt` → `Confirm Receipt & Update Need`) → `PATCH /api/institutions/contributions/:id/confirm-receipt`.
- **Outcome:** Releases pledged `reservedQuantity`, increments `fulfilledQuantity` by `receivedQuantity`, recalculates `remainingQuantity`, transitions Need to `PARTIALLY_FULFILLED` or `FULFILLED`, and sets contribution `status = RECEIPT_CONFIRMED`. Donor `/donor` Giving History & detail screen displays `Completed` / `"Contribution Received!"` with institution remarks, while Institution History (`/institution/history`) records the settled contribution.

---

### Option B — Direct Donation Offer (`DIRECT_OFFER`)
1. **Donor Submission:** Selects `"Make a Direct Donation"`, picks an `APPROVED` & `isActive` institution, fills item name, category, quantity, unit, description, preferred delivery method, attribution (`INDIVIDUAL` / `COMMUNITY`), and optional JPG/PNG photo → `POST /api/donations` (`donationKind: 'DIRECT_OFFER'`, idempotent, unapproved institutions blocked `403`). Stores `needId: null` on `donations` without altering `needs`.
2. **Institution Review:** Institution sees `Direct Offer` pill & `Direct Donation Offer Details` (item name, category, description, preferred method, authenticated photo stream via `/api/institutions/contributions/:id/photo`) on `/institution/donations` and `/institution/donations/:donationId`, and accepts (`SUBMITTED` → `ACCEPTED`) or rejects (`REJECTED` with reason).
3. **Pickup / Delivery & Receipt Confirmation:** Follows the same shared coordination (`PICKUP_ARRANGED`) and exclusive Institution receipt confirmation (`RECEIPT_CONFIRMED` via `confirm-receipt`), updating Donor's Giving timeline (`Contribution Received!`) without modifying any `NeedModel` quantities.

---

## 1b. Verified Preview vs Operational Access & Development Test Mode
- **Institution & Restaurant Preview Modes:** Pending / non-approved institutions redirect to `/institution/pending` (with demonstration-only `/institution/dashboard/preview`, blocked `403` on operational routes). Non-approved restaurants redirect to `/restaurant/status` (`403` on `/api/restaurants/dashboard-access`; `/restaurant/preview` is a Vite dev shell).
- **Development Testing Mode (`NODE_ENV=development` + `DEV_TEST_MODE=true`):**
  - Strictly disabled in production (startup aborts if enabled in `production`; `/api/dev-test/*` returns `404`). Cannot be enabled via query params or `localStorage`.
  - Connects Express to isolated `hridaya_test` (`DEV_TEST_DB_NAME`, refusing `hridaya_db`) and seeds QA accounts (`npm run seed:qa` or `POST /api/dev-test/seed` using local `DEV_TEST_PASSWORD`).
  - QA Donor, QA Approved Institution, and QA Approved Restaurant sign in normally via `/login` (`POST /api/auth/login`) and access their operational dashboards directly, while QA Pending accounts remain blocked (`403`). Ordinary user approvals and `hridaya_db` records remain untouched.

---

## 2. Implemented Restaurant Surplus-Food Workflow (`FoodOffer`)

1. **Auth, Onboarding & Dashboard Entry:**
   - Traditional signup (`POST /api/auth/register/restaurant`) or Google onboarding (`POST /api/restaurants/onboarding`) enters pending verification (`/restaurant/status`, `403` on `/api/restaurants/dashboard-access`). `APPROVED` restaurants access `/restaurant`.
2. **Central `+` Button & Offer Creation (`/restaurant/offers/new` → `POST /api/food-offers`):**
   - Clicking the mobile or desktop central `+` button navigates cleanly to `/restaurant/offers/new` (`RestaurantCreateOfferPage`) regardless of whether open institution needs exist.
   - Supports optional photo upload (`JPG`/`PNG <= 5 MB`), client + server `Idempotency-Key` deduplication, and `Save Draft` vs `Publish Food Offer`.
3. **Explainable Rule-Based Eligibility Screening (`r-food-eligibility.service.ts`):**
   - Evaluates category, positive quantity, future `availableUntil`, configurable operational lead window (`FOOD_MIN_PICKUP_LEAD_MINUTES`), pickup address, `COOKED_MEALS` preparation timestamp, recorded storage type (plus recorded temperature when thermal without inventing universal °C safety cutoffs), sealed packaging, and non-unsafe flag before publishing or matching.
   - Missing safety info or failures keep the offer as `PENDING_CHECK`/`INELIGIBLE` (never published or exposed to matching).
4. **Explainable Matching & Institution Acceptance (`/institution/offers`):**
   - Approved restaurants rank open food needs for eligible offers via normalized rule-based formula `S = 0.30D + 0.25U + 0.20Q + 0.25T` (no trained ML).
   - Verified `APPROVED` institutions discover eligible non-expired offers on `/institution/offers` (`GET /api/institutions/food-offers`), accept atomically (`PATCH .../accept`, preventing concurrent double-allocation with `409`), coordinate pickup (`PICKUP_SCHEDULED`), and exclusively confirm physical receipt (`RECEIPT_CONFIRMED`).
   - Both Restaurant (`/restaurant/offers/:offerId`) and Institution immediately see updated fulfilment timeline and receipt remarks across page reloads, with Donor `needs` / `donations` math kept isolated.
