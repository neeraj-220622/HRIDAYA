# HRIDAYA — Complete Application Workflow Discovery & Documentation

**Platform:** HRIDAYA — *A Little From You*  
**Scope:** Full-stack architectural, workflow, database, API, status lifecycle, and security analysis across all portals and roles (strictly excluding AI chatbot/conversational/voice assistant features; explainable rule-based smart matching included).

---

## Classification Legend

Every capability in this report is classified using the following evidence-based labels:

- **Implemented and verified in code** — Frontend UI, API route, backend controller/service, and Mongoose persistence are wired end-to-end.
- **Partially implemented** — Core flow works, but a sub-feature, UI surface, or edge-case action is incomplete or read-only.
- **Frontend only** — UI exists without backend persistence.
- **Backend only** — API/service exists without a dedicated frontend UI caller.
- **Planned but not implemented** — Referenced in domain concepts/placeholders without active implementation.
- **Broken or disconnected** — Endpoint or component has a mismatch or dead path.

---

## 1. Executive Summary

HRIDAYA is a multi-portal, needs-driven donation and resource coordination platform built on **React + TypeScript + Vite + Tailwind CSS + React Router + Axios** across three frontend applications (`client`, `admin-portal`, `field-officer-portal`) and a unified **Node.js + Express + TypeScript + MongoDB + Mongoose** backend (`server`).

The platform coordinates seven user roles across six operational dashboards:
1. **Individual Donors (`DONOR`)** & **Community Representatives (`COMMUNITY_REPRESENTATIVE`)** — shared Donor Workspace (`client`) with role-gated capabilities.
2. **Restaurant / Hotel Representatives (`RESTAURANT_REPRESENTATIVE`)** — surplus food & safety-checked matching portal (`client/src/features/restaurant`).
3. **Institution Representatives (`INSTITUTION_REPRESENTATIVE`)** — verified orphanage/old-age home portal (`client/src/features/institution`).
4. **Administrators (`ADMIN`)** — governance, verification approval, officer assignment, operational monitoring, and ImpactTrack oversight (`admin-portal`).
5. **Field Verification Officers (`VERIFICATION_OFFICER`)** — physical inspection visits, evidence capture, checklist & PDF report submission (`field-officer-portal`).

**Key Verified Architectural Strengths:**
- **Strict verification gates:** Unverified institutions (`PENDING`, `UNDER_REVIEW`, `REJECTED`, `NOT_SUBMITTED`) and unapproved restaurants (`SUBMITTED`, `CORRECTION_REQUIRED`, `REJECTED`) cannot publish public needs or food offers (`requireApprovedInstitutionContext`, `requireApprovedRestaurant`).
- **Atomic multi-donor & multi-item accounting:** Need fulfilment uses atomic MongoDB capacity reservation (`reservedQuantity`) on acceptance and settlement (`fulfilledQuantity`) on receipt confirmation, preventing concurrent over-allocation.
- **Rule-based food safety & explainable smart matching:** Surplus food offers must pass 7 deterministic safety checks (`evaluateFoodOfferEligibility`) before entering weighted matching (`scoreEligibleOfferForNeed`: `0.30*D + 0.25*U + 0.20*Q + 0.25*T`).
- **Mutual Pickup Coordination, Email OTP Handover & Private PDF Receipts:** Both Self-Delivery (`DELIVER_BY_DONOR`) and Institution Pickup (`PICKUP_BY_INSTITUTION`) require explicit travel checkboxes, single-use HMAC-SHA256 email OTP verification, welfare acknowledgements, post-handover cancellation locks, and private GridFS/local PDF digital receipts.
- **Private binary storage:** Sensitive verification documents, inspection evidence, donation photos, ImpactTrack evidence, and digital receipts are stored privately via `privateDocumentStorage.service.ts` (GridFS + local fallback) and streamed only after role/ownership checks.

---

## 2. Application Architecture Overview

### 2.1 Repository Structure

```text
HRIDAYA/
├── client/                  # Main Web App + PWA (Port 5173): Home, Auth, Donor/Community, Restaurant, Institution, Verification Partner
├── admin-portal/            # Admin Portal (Port 5174): Overview, Institutions, Restaurants, Field Officers, Users, Operations, Analytics, ImpactTrack
├── field-officer-portal/    # Field Verification Officer Portal (Port 5175): Assignments, Physical Visits, Checklists, Evidence, History, Profile
└── server/                  # Express + TypeScript REST API (Port 5000) & MongoDB/Mongoose + GridFS
```

### 2.2 Cross-Cutting Infrastructure
- **Authentication & RBAC:** Stateless JWT (`auth.service.ts`) verified on every protected request by `authenticate` (`auth.middleware.ts`), which re-queries `User` (`select('role isActive emailVerified')`) so deactivated or unverified accounts are rejected immediately (`401`/`403`) regardless of token claims.
- **Email & OTP:** `email.service.ts` (`emailDeliveryStore.sendEmail`) using Nodemailer; `emailVerification.service.ts` for account OTP/link verification; `pickupCoordination.service.ts` for handover verification OTPs.
- **Private Document Storage:** `privateDocumentStorage.service.ts` (`PRIVATE_DOCUMENTS_BUCKET_NAME = 'private_documents'` in MongoDB GridFS, with local private disk fallback under `server/uploads/private`).
- **Notifications:** `notification.model.ts` + `notification.service.ts` (`createNotificationSafe`, `notifyInstitutionRepresentatives`) with idempotent `eventKey` deduplication and 90-day TTL, polled/rendered via `NotificationBell` and `ToastProvider`.

---

## 3. User Roles and Permissions

Defined in `server/src/models/user.model.ts` (`USER_ROLES`):

| Role | Portal | Registration Path | Approval / Gate | Core Capabilities |
| :--- | :--- | :--- | :--- | :--- |
| `DONOR` | `client` (`/donor`) | Public `/register` or Google OAuth | Email OTP verified; Aadhaar KYC onboarding optional/skippable | Browse needs & nearby institutions, create `NEED_FULFILMENT` & `DIRECT_OFFER` donations, communities/drives, Celebrate with Purpose occasions, OTP handover & receipt download, ImpactTrack verification partner |
| `COMMUNITY_REPRESENTATIVE` | `client` (`/donor`) | Public `/register` or Google OAuth | Email OTP verified | Scoped Donor workspace: communities, drives, need/direct donations, OTP handover, ImpactTrack verification partner. **Blocked (`403`)** from individual Donor Aadhaar KYC onboarding and personal Special Occasions |
| `RESTAURANT_REPRESENTATIVE` | `client` (`/restaurant`) | `/register` (multipart FSSAI + Owner ID) or Google + `/restaurant/onboarding` | Email verified + Admin `APPROVED` (`requireApprovedRestaurant`) | Create surplus food offers, run eligibility checks, view rule-based matching needs, submit to needs, coordinate pickup/delivery, view history |
| `INSTITUTION_REPRESENTATIVE` | `client` (`/institution`) | Public `/register` + `/institution/onboarding` (3 documents + declaration) | Email verified + Admin `APPROVED` (`requireApprovedInstitutionContext`) | Publish single/multi-item needs, target eligible restaurants, accept/reject/cancel contributions, accept/reject restaurant food offers, coordinate mutual pickup & OTP handover, Share Impact & ImpactTrack utilisation reports |
| `ADMIN` | `admin-portal` (`/overview`) | Seeded (`create-admin.ts`); public signup **blocked (`403`)** | Active `ADMIN` user | Review institutions/restaurants, assign & reassign Field Officers, make final institution/restaurant approval decisions, manage users & field officers, monitor needs/donations/food offers/complaints/analytics, oversee ImpactTrack |
| `VERIFICATION_OFFICER` | `field-officer-portal` (`/`) | Admin-created OR `/register` (`fieldOfficerUpload.middleware.ts`); public `/api/auth/register` **blocked (`403`)** | Active `VERIFICATION_OFFICER` user | View assigned inspections, start visits, request reschedule, complete checklist, upload evidence photos, submit inspection report & recommendation (`APPROVE` / `REJECT` / `REINSPECT`), download inspection PDF |

---

## 4. Individual Donor Workflow (`DONOR`)

**Frontend Entry:** `client/src/features/donor/d-dashboard.tsx`, `d-navigation.tsx`, `d-home-section.tsx`, `d-needs-browser.tsx`, `d-need-detail-panel.tsx`, `d-new-donation-modal.tsx`, `d-giving-section.tsx`, `d-occasion-flow.tsx`, `d-profile-section.tsx`, `d-onboarding.tsx`.

| Step | Action | Frontend Component | Backend Endpoint & Service | Status |
| :--- | :--- | :--- | :--- | :--- |
| 1–2 | Registration, Email OTP Verification & Login (Local or Google) | `Register.tsx`, `VerifyEmail.tsx`, `EmailVerificationCard.tsx`, `Login.tsx` | `POST /api/auth/register`, `POST /api/auth/verify-email`, `POST /api/auth/login`, `POST /api/auth/google` (`auth.service.ts`, `emailVerification.service.ts`) | **Implemented and verified in code** |
| 3 | Optional Aadhaar KYC & Location Setup | `d-onboarding.tsx`, `d-location-control.tsx` | `GET/PUT /api/donor/onboarding`, `POST /api/donor/onboarding/skip`, `PATCH /api/donor/location` | **Implemented and verified in code** |
| 4 | Browse Verified Institutions (distance-sorted via Haversine) | `d-nearby-institutions.tsx` | `GET /api/donor/institutions/nearby` (`d-nearby-institutions.service.ts`) | **Implemented and verified in code** |
| 5–6 | Browse Institutional Needs & View Need / Multi-Item Details | `d-needs-browser.tsx`, `d-need-detail-panel.tsx` | `GET /api/donor/needs`, `GET /api/donor/needs/:id` (or `/api/needs`) | **Implemented and verified in code** |
| 7–10 | Select Quantity, Contribution Type (`INDIVIDUAL`/`COMMUNITY`), Mandatory Delivery Method (`DELIVER_BY_DONOR` vs `PICKUP_BY_INSTITUTION`), and Submit (`NEED_FULFILMENT` or `DIRECT_OFFER`) | `d-need-detail-panel.tsx`, `d-new-donation-modal.tsx` | `POST /api/donor/donations` or `POST /api/donations` (`createDonation` in `d-donor.service.ts`, `Idempotency-Key` deduplication) | **Implemented and verified in code** |
| 11–12 | Track Status & Mutual Pickup Coordination (Propose/Accept/Reject Schedule, Travel Checkbox, On the Way / Pickup OTP) | `d-giving-section.tsx`, `PickupCoordinationCard.tsx` | `GET /api/pickup/donation/:id`, `POST /api/pickup/donation/:id/propose`, `/respond`, `/stage`, `/otp/request`, `/otp/verify` | **Implemented and verified in code** |
| 13–14 | Receive Institution Receipt Confirmation, Download Digital PDF Receipt, View Share Impact & ImpactTrack | `d-giving-section.tsx`, `d-donation-impact-updates.tsx`, `d-impacttrack-panel.tsx` | `GET /api/pickup/donation/:id/receipt`, `GET /api/donations/:id/impact-updates`, `GET /api/donations/:id/utilisation`, `POST /api/donations/:id/utilisation-concerns` | **Implemented and verified in code** |
| 15 | View Donation History | `d-giving-section.tsx` | `GET /api/donor/donations`, `GET /api/donor/donations/:id` | **Implemented and verified in code** |
| 16 | Celebrate with Purpose (Special Occasions) & Profile | `d-occasion-flow.tsx`, `d-profile-section.tsx` | `GET/POST /api/donor/occasions`, `GET /api/auth/me` | **Implemented and verified in code** |

---

## 5. Community / Apartment Representative Workflow (`COMMUNITY_REPRESENTATIVE`)

**Frontend Entry:** Uses the same `DonorDashboard` (`/donor`) with role-scoped workspace data (`d-communities-section.tsx`, `d-community-detail.tsx`, `d-drive-detail.tsx`).

| Step | Feature | Implementation Details | Classification |
| :--- | :--- | :--- | :--- |
| 1 | Registration & Login | Registers with `COMMUNITY_REPRESENTATIVE` role; `d-donor.routes.ts` grants access to `donorOrCommunityRep` routes while blocking (`403`) `GET/PUT /api/donor/onboarding`, `POST /api/donor/onboarding/skip`, and `/api/donor/occasions*` | **Implemented and verified in code** |
| 2 | Create / Join Community & Approve Members | `DonorCommunity` (`d-community.model.ts`). `POST /api/communities` (creator becomes `CREATOR` + `ACTIVE`), `POST /api/communities/:id/join` (`PENDING`), `PATCH /api/communities/:id/members/:memberId` (`CREATOR`/`ADMIN` approves/rejects/removes) | **Implemented and verified in code** |
| 3 | Organise Community Collection Drives | `CommunityDrive` (`d-drive.model.ts`). `POST /api/donor/drives` requires `ACTIVE` membership; `PATCH /api/donor/drives/:id/inventory`, `/pickup`, `/complete` | **Implemented and verified in code** |
| 4 | Submit Aggregated Community Contributions | Donor/Rep selects `contributionType: 'COMMUNITY'` + `communityId` when donating to a Need or Direct Offer; requires `ACTIVE` membership; attributes `actualDonorName` + `communityName` | **Implemented and verified in code** |
| 5 | Collect Individual Pledges *Inside* a Drive & Auto-Convert Drive Inventory to a `Donation` | `CommunityDrive.collectedItems` is incremented manually via `patchDriveInventory` and `completeDrive` marks the drive `COMPLETED`, but completing a drive does **not** automatically create a `Donation` record against an institutional `NeedModel` unless submitted separately via `POST /api/donations` | **Partially implemented** |

**Key Distinction (`DONOR` vs `COMMUNITY_REPRESENTATIVE`):**  
`DONOR` can complete individual Aadhaar KYC and submit Celebrate with Purpose occasion requests; `COMMUNITY_REPRESENTATIVE` receives a scoped workspace (`getDonorWorkspaceData`) without KYC or personal occasions and focuses on community groups, drives, and community-attributed donations.

---

## 6. Restaurant / Hotel Workflow (`RESTAURANT_REPRESENTATIVE`)

**Frontend Entry:** `client/src/features/restaurant/r-routes.tsx` (`RestaurantApprovalGuard`), `r-onboarding.tsx`, `r-application-status.tsx`, `r-dashboard.tsx`, `r-create-offer.tsx`, `r-explore-requests.tsx`, `r-search-requests.tsx`, `r-food-request-details.tsx`, `r-offer-details.tsx`, `r-my-donations.tsx`, `r-donation-history.tsx`, `r-delivery-coordination.tsx`, `r-profile.tsx`.

1. **Registration & Approval Gate:**
   - Traditional signup (`POST /api/auth/register/restaurant` with FSSAI certificate + owner ID proof) or Google signup + `POST /api/restaurants/onboarding`.
   - `Restaurant.applicationStatus` starts at `SUBMITTED`. Until Admin sets `APPROVED`, `RestaurantApprovalGuard` redirects to `/restaurant/status` and `requireApprovedRestaurant` rejects API calls with `403 RESTAURANT_NOT_APPROVED`.
2. **Create Surplus Food Offer & Safety Check:**
   - `r-create-offer.tsx` -> `POST /api/food-offers` (`createFoodOfferController` -> `r-food-offer.service.ts`).
   - Collects `itemName`, `foodCategory` (`COOKED_MEALS` | `PACKED_FOOD` | `RAW_INGREDIENTS`), `quantity`, `unit` (`Meals` | `Kg` | `Packs`), `preparedAt`, `availableUntil`, `storageType` (`HOT_HELD` | `REFRIGERATED` | `FROZEN` | `ROOM_TEMPERATURE` | `AMBIENT_SEALED`), `storageTemperatureCelsius`, `sealedPackaging`, `markedUnsafe`, `pickupAddress`, `preferredDeliveryMethod` (`INSTITUTION_PICKUP` | `RESTAURANT_DELIVER`), optional photo.
   - `evaluateFoodOfferEligibility()` runs deterministically on create, update, publish, and submit-to-need. **Ineligible offers (`INELIGIBLE`) cannot be published or matched (`400`).**
3. **Rule-Based Matching & Submission to Institutions:**
   - `GET /api/food-offers/matching-needs` & `GET /api/food-offers/:offerId/matching-needs` return food-only (`FOOD`/`GROCERIES`) active needs from `APPROVED` institutions, scored by `scoreEligibleOfferForNeed` (blocked if `eligibilityStatus !== 'ELIGIBLE'`).
   - `POST /api/food-offers/:offerId/publish` makes an `ELIGIBLE` offer visible to institutions (`GET /api/food-offers/available` / `GET /api/institutions/food-offers`).
   - `POST /api/food-offers/:offerId/submit-to-need` targets a specific Need / Need Item.
4. **Acceptance, Mutual Pickup, OTP & Receipt:**
   - Institution accepts (`PATCH /api/food-offers/:offerId/accept` atomically) -> `PickupCoordinationCard` manages schedule proposal/confirmation, travel acknowledgement, OTP handover (`POST /api/pickup/food-offer/:id/otp/request` & `/verify`), and PDF receipt download (`GET /api/pickup/food-offer/:id/receipt`).
   - **Status:** **Implemented and verified in code**.

---

## 7. Institution Workflow (`INSTITUTION_REPRESENTATIVE`)

**Frontend Entry:** `client/src/features/institution/i-InstitutionEntryRedirect.tsx`, `i-InstitutionOnboardingPage.tsx`, `i-InstitutionPendingPage.tsx`, `i-InstitutionRejectedPage.tsx`, `i-InstitutionDashboardPage.tsx`, `i-InstitutionNeedsPage.tsx`, `i-InstitutionCreateNeedPage.tsx`, `i-InstitutionNeedDetailPage.tsx`, `i-InstitutionDonationsPage.tsx`, `i-InstitutionDonationDetailPage.tsx`, `i-InstitutionFoodOffersPage.tsx`, `i-InstitutionHistoryPage.tsx`, `i-ImpactTrackPage.tsx`, `i-ShareImpactModal.tsx`, `i-InstitutionProfilePage.tsx`.

### 7.1 Institution Registration & Verification Restrictions
- Representative uploads 3 mandatory private documents (`REGISTRATION_CERTIFICATE`, `ADDRESS_PROOF`, `REPRESENTATIVE_AUTHORIZATION`) via `POST /api/institutions/documents/upload` and submits `POST /api/institutions/register` with `declarationAccepted: true`.
- `Institution.verificationStatus` transitions: `NOT_SUBMITTED` -> `PENDING` -> `UNDER_REVIEW` -> `APPROVED` or `REJECTED`.
- **Unverified Institution Restrictions (enforced in backend):** `requireApprovedInstitutionContext` (`i-institution.service.ts`) checks `isActive: true` and `verificationStatus === 'APPROVED'`. Any `PENDING`, `UNDER_REVIEW`, `REJECTED`, or `NOT_SUBMITTED` institution receives `403` when attempting to access `/api/institutions/dashboard`, `/api/institutions/needs*`, `/api/institutions/contributions*`, `/api/institutions/food-offers*`, or `/api/institutions/utilisation*`. (Note: Suspension is controlled at the `User.isActive` level via Admin `PATCH /api/admin/users/:id/status`, which immediately returns `401` on `authenticate`.)
- During `PENDING` / `UNDER_REVIEW`, the institution can view tracking, acknowledge an assigned Field Officer's visit (`PATCH /api/institutions/me/visit/acknowledge`), or request a reschedule (`PATCH /api/institutions/me/visit/reschedule`).

### 7.2 Needs, Contributions, Food Offers & ImpactTrack
- **Needs Management:** `POST /api/institutions/needs` creates single-item or multi-item (`isMultiItem: true`, `items[]`) needs; food-only needs can optionally target `ANY_ELIGIBLE_RESTAURANT` or `SPECIFIC_RESTAURANT` (`GET /api/institutions/eligible-restaurants`).
- **Incoming Contributions:** `GET /api/institutions/contributions`, `PATCH .../accept` (reserves `NeedModel` capacity atomically), `PATCH .../reject` (requires reason), `PATCH .../cancel` (allowed **only before** physical handover starts; releases `reservedQuantity`), `PATCH .../confirm-receipt` (settles `reservedQuantity` into `fulfilledQuantity`).
- **Restaurant Food Offers:** `GET /api/institutions/food-offers`, `PATCH .../accept`, `/reject`, `/pickup`, `/confirm-receipt`, `/cancel`.
- **Share Impact & ImpactTrack:** `POST /api/institutions/contributions/:id/impact-updates` (`i-ShareImpactModal.tsx`) uploads distribution photos & thank-you notes for donors; `POST /api/institutions/utilisation/reports` (`i-ImpactTrackPage.tsx`) logs stock utilisation (`utilized`, `damaged`, `transferred`, `unaccounted`, `inStock`) with supporting evidence.
- **Status:** **Implemented and verified in code**.

---

## 8. Admin Workflow (`ADMIN`)

**Frontend Entry:** `admin-portal/src/App.tsx` (`AdminLayout.tsx`), `OverviewPage.tsx`, `InstitutionsPage.tsx`, `RestaurantsPage.tsx`, `FieldOfficersPage.tsx`, `UsersPage.tsx`, `DonationsPage.tsx`, `ReportsPage.tsx`, `ImpactTrackPage.tsx`, `SettingsPage.tsx`.

| Capability | Frontend Page | Backend Endpoint (`a-admin.routes.ts`) | Authority Boundary & Status |
| :--- | :--- | :--- | :--- |
| Overview Metrics | `OverviewPage.tsx` | `GET /api/admin/overview` | **Implemented and verified in code** |
| Institution Applications, Document Streaming, Inspection Report & PDF | `InstitutionsPage.tsx` | `GET /api/admin/institutions`, `/documents/:docId`, `/inspection-report`, `/inspection-report/pdf` | **Implemented and verified in code** |
| Field Officer Assignment & Reassignment | `InstitutionsPage.tsx`, `FieldOfficersPage.tsx` | `POST /api/admin/institutions/:id/assign-officer`, `PATCH /api/admin/inspections/:id/reassign`, `GET/POST /api/admin/field-officers` | **Implemented and verified in code** |
| Final Institution Approval / Rejection | `InstitutionsPage.tsx` | `PATCH /api/admin/institutions/:id/decision` | **Admin-only authority**; Field Officer cannot approve/reject. **Implemented and verified in code** |
| Restaurant Verification & Decision | `RestaurantsPage.tsx` | `GET /api/admin/restaurants`, `/documents/:docId`, `PATCH /api/admin/restaurants/:id/decision` | Document-only Admin review (`APPROVED`, `REJECTED`, `CORRECTIONS_REQUIRED`). **Implemented and verified in code** |
| User Status Management (Activate / Suspend) | `UsersPage.tsx` | `GET /api/admin/users`, `PATCH /api/admin/users/:id/status` | Prevents Admin self-deactivation. **Implemented and verified in code** |
| Operational Monitoring (Needs, Donations, Food Offers, Analytics) | `DonationsPage.tsx`, `ReportsPage.tsx` | `GET /api/admin/needs`, `/donations`, `/food-offers`, `/reports` | **Implemented and verified in code** |
| Complaints & Support Monitoring | `OverviewPage.tsx` / `AdminSupportDesk.tsx` | `GET /api/admin/complaints`, `GET/PATCH /api/support/tickets*` | `PlatformComplaint` read-only list (`listAdminComplaints`); Support Tickets full lifecycle. **Implemented and verified in code** |
| ImpactTrack Oversight & Partner Assignment | `ImpactTrackPage.tsx` | `GET/POST /api/admin/utilisation-reports*`, `/verification-partners*`, `/utilisation-concerns*` | **Implemented and verified in code** |

---

## 9. Field Officer Workflow (`VERIFICATION_OFFICER`)

**Frontend Entry:** `field-officer-portal/src/App.tsx` (`fo-shell.tsx`), `fo-login.tsx`, `fo-register.tsx`, `fo-verify-email.tsx`, `fo-dashboard.tsx`, `fo-assignments.tsx`, `fo-institution-details.tsx`, `fo-visit-details.tsx`, `fo-checklist.tsx`, `fo-evidence.tsx`, `fo-report-preview.tsx`, `fo-history.tsx`, `fo-report-details.tsx`, `fo-profile.tsx`.

1. **Onboarding & Profile:** Created by Admin (`POST /api/admin/field-officers`) or self-registered (`POST /api/field-officer/auth/register` with credentials upload), followed by email verification.
2. **Assigned Inspections:** `GET /api/field-officer/dashboard`, `GET /api/field-officer/assignments`, `GET /api/field-officer/assignments/:assignmentId`, and private document viewing (`GET .../documents/:documentId`).
3. **Visit Execution:** Officer starts visit (`POST .../start`), or requests reschedule (`POST .../reschedule-request`, resolved by Admin).
4. **Checklist & Evidence:** `PUT /api/field-officer/visits/:visitId/checklist` records `VERIFIED` / `NOT_VERIFIED` / `NEEDS_CLARIFICATION` / `NOT_APPLICABLE` per item; `POST .../evidence` uploads categorized photos (`EXTERIOR`, `NAME_BOARD`, `FACILITIES`, `ACCOMMODATION`, `DINING_KITCHEN`, `SANITATION`, `SAFETY`, `OTHER`).
5. **Report Submission & Recommendation:** `POST /api/field-officer/visits/:visitId/submit` creates an immutable `InspectionReport` with `recommendation` (`RECOMMEND_APPROVAL` | `RECOMMEND_REINSPECTION` | `RECOMMEND_REJECTION`), updates `Institution.verificationTracking.inspectionReportSubmitted = true`, and notifies Admin. **The Field Officer never changes `Institution.verificationStatus` to `APPROVED` or `REJECTED`; final decision belongs strictly to `ADMIN`.**
6. **History & PDF:** `GET /api/field-officer/history`, `GET /api/field-officer/reports/:reportId/pdf` (`inspectionPdf.service.ts`).
- **Status:** **Implemented and verified in code**.

---

## 10. Cross-Dashboard Connectivity

### Workflow 1: Institution Verification (`Institution -> Admin -> Field Officer -> Admin -> Institution`)
1. **Institution** submits onboarding + 3 private documents (`verificationStatus: 'PENDING'`).
2. **Admin** reviews documents (`UNDER_REVIEW`) and assigns **Field Officer** (`InspectionAssignment` created, notification `INSPECTION_ASSIGNED` sent to Officer and Institution).
3. **Institution** acknowledges visit or requests reschedule; **Field Officer** conducts physical visit, fills checklist, uploads evidence, and submits `InspectionReport` (`INSPECTION_REPORT_SUBMITTED` notification to Admin).
4. **Admin** reviews report/PDF and issues final `decideInstitutionApplication` (`APPROVED` or `REJECTED`), unlocking the Institution Dashboard (or showing `i-InstitutionRejectedPage.tsx`).

### Workflow 2: Multi-Donor Contribution (`Institution -> Donor A/B/C -> Institution`)
See Section 11 below for atomic reservation, concurrency, and settlement mechanics.

### Workflow 3: Restaurant Surplus Food (`Restaurant -> Eligibility -> Matching -> Institution -> Pickup/OTP -> Receipt`)
1. **Restaurant** creates offer -> `evaluateFoodOfferEligibility` marks `ELIGIBLE`, `PENDING_CHECK`, or `INELIGIBLE`.
2. **Restaurant** publishes offer or submits to a matching `FOOD`/`GROCERIES` Need (`scoreEligibleOfferForNeed`).
3. **Institution** accepts offer (`acceptFoodOfferByInstitution` with atomic `offerStatus` filter).
4. Both parties coordinate schedule, confirm travel checkbox, exchange 6-digit email OTP, settle receipt (`RECEIPT_CONFIRMED`), and download PDF receipt.

### Workflow 4: Donation Fulfilment (`Donor -> Institution Need -> Mutual Coordination -> OTP -> Digital Receipt -> ImpactTrack`)
1. **Donor** selects Need (or Direct Offer), quantity, and delivery method (`DELIVER_BY_DONOR` or `PICKUP_BY_INSTITUTION`).
2. **Institution** accepts (`ACCEPTED`, reserves quantity).
3. Parties mutually confirm schedule (`CONFIRMED`), travelling party checks mandatory confirmation box (`OUT_FOR_DELIVERY` or `PICKUP_INITIATED`), opposite party receives 6-digit email OTP, verifying party enters OTP + welfare acknowledgement checkbox -> `COMPLETED` / `RECEIPT_CONFIRMED` + PDF receipt generated.
4. **Institution** can then submit **Share Impact** updates and **ImpactTrack** utilisation reports visible to the Donor.

### Workflow 5: Community Donation Drive (`Community Rep -> Drive -> Aggregated Donation -> Institution`)
1. **Community Rep** creates community (`DonorCommunity`) and drive (`CommunityDrive` targeting an `APPROVED` institution).
2. Community members are approved (`ACTIVE`) and community-attributed donations (`sourceType: 'COMMUNITY'`) are submitted via `POST /api/donations` or `/api/communities/:id/donations`, linking to `Institution` fulfilment and `DonorCommunity.activities`.

---

## 11. Multi-Donor Contribution Logic

Implemented in `server/src/features/donor/d-donor.service.ts` and `server/src/features/institution/i-contribution.service.ts`:

- **Separate Quantity Buckets on `NeedModel` & `INeedRequestItem`:**
  - `quantityRequired`: Total target requested by Institution.
  - `reservedQuantity`: Sum of `ACCEPTED` / `PICKUP_ARRANGED` / `DELIVERED` contributions not yet receipt-confirmed.
  - `fulfilledQuantity`: Sum of `receivedQuantity` from `RECEIPT_CONFIRMED` contributions.
  - `remainingQuantity = max(0, quantityRequired - fulfilledQuantity)`.
  - `unallocatedRemaining = max(0, quantityRequired - fulfilledQuantity - reservedQuantity)`.
- **Example (Required = 100 notebooks; Donor A = 30, Donor B = 40, Donor C = 30):**
  1. All 3 donations are created with `status: 'SUBMITTED'` (`POST /api/donations`) as long as each `quantity <= unallocatedRemaining` (checked inside `runInOptionalTransaction`).
  2. As Institution accepts A (30), B (40), and C (30), `acceptContributionAtomic` atomically increments `reservedQuantity` (30 -> 70 -> 100) using a conditional MongoDB filter ensuring `fulfilledQuantity + reservedQuantity + qty <= quantityRequired`. Any concurrent 4th acceptance fails with `409`.
  3. If Institution cancels an accepted contribution before handover starts, `releaseNeedCapacityAtomic` decrements `reservedQuantity`.
  4. As each contribution completes OTP verification / `confirmContributionReceipt`, `settleNeedCapacityAtomic` decrements `reservedQuantity` and increments `fulfilledQuantity`, transitioning `Need.status` to `PARTIALLY_FULFILLED` (when `0 < fulfilledQuantity < quantityRequired`) and `FULFILLED` (when `fulfilledQuantity >= quantityRequired` and `reservedQuantity === 0`).

---

## 12. Food Eligibility and Smart Matching

Implemented in `server/src/features/restaurant/r-food-eligibility.service.ts`:

### 12.1 Seven Deterministic Food Safety Rules (`evaluateFoodOfferEligibility`)
1. `SUPPORTED_CATEGORY`: `COOKED_MEALS`, `PACKED_FOOD`, or `RAW_INGREDIENTS`.
2. `POSITIVE_QUANTITY`: `quantity > 0`.
3. `NOT_EXPIRED`: `availableUntil > now`.
4. `PICKUP_FEASIBLE`: `availableUntil - now >= env.FOOD_MIN_PICKUP_LEAD_MINUTES` and `pickupAddress.length >= 8`.
5. `PREPARATION_TIME_VALID`: Mandatory for `COOKED_MEALS`; `preparedAt <= now` and `preparedAt < availableUntil`.
6. `STORAGE_CONDITIONS_RECORDED`: Valid `storageType`; if thermal (`HOT_HELD`, `REFRIGERATED`, `FROZEN`), `storageTemperatureCelsius` is mandatory.
7. `HYGIENIC_PACKAGING` & `NOT_MARKED_UNSAFE`: `sealedPackaging === true` and `markedUnsafe !== true`.

Any hard failure produces `INELIGIBLE` and blocks publishing/matching. Missing non-fatal metadata on a draft produces `PENDING_CHECK`.

### 12.2 Explainable Weighted Matching (`scoreEligibleOfferForNeed`)
Throws an error if `eligibilityStatus !== 'ELIGIBLE'`. Computes a `0–100` composite score with human-readable explanation:
$$\text{Score} = 0.30 \cdot D + 0.25 \cdot U + 0.20 \cdot Q + 0.25 \cdot T$$
- $D$ (`distanceSuitability`): `90` if same city, else `50`.
- $U$ (`needUrgency`): `HIGH = 95`, `MEDIUM = 65`, `LOW = 35`.
- $Q$ (`quantityCompatibility`): `round(40 + (min(offerQty, remaining) / max(offerQty, remaining)) * 60)`.
- $T$ (`collectionTimeSuitability`): `90` if `need.requiredByDate >= offer.availableUntil`, else `60`.

---

## 13. Donation Pickup and Delivery

Implemented in `server/src/services/pickupCoordination.service.ts`, `server/src/routes/pickupCoordination.routes.ts`, and `client/src/components/pickup/PickupCoordinationCard.tsx`:

- **Two Handover Methods:** `DELIVER_BY_DONOR` (*Donor Drops Off at Institution* / *I Will Deliver Myself*) and `INSTITUTION_PICKUP` (*Institution / Volunteer Pickup* / *Institution Will Pick Up*).
- **Mutual Schedule Negotiation:** Either party proposes (`POST /api/pickup/:targetType/:targetId/propose` -> `PROPOSED` or `RESCHEDULE_REQUESTED`); the counterparty accepts or rejects with reason (`POST .../respond` -> `CONFIRMED` or `REJECTED`), with anti-self-accept (`403`) and optimistic `currentVersion` checks (`409`).
- **Travel Confirmation & Cancellation Lock:**
  - **Self-Delivery:** Donor checks mandatory confirmation box and clicks **On the Way** (`OUT_FOR_DELIVERY`).
  - **Institution Pickup:** Institution checks mandatory confirmation box and clicks **Initiate Pickup** (`PICKUP_INITIATED`).
  - Once either `OUT_FOR_DELIVERY` or `PICKUP_INITIATED` is reached, `cancelInstitutionContribution` and `cancelContributionAtomic` block cancellation (`409`), and the Institution UI hides **Cancel Contribution**.

---

## 14. Receipt and Acknowledgement

Implemented in `pickupCoordination.service.ts` and `donationReceiptPdf.service.ts`:

- **Single-Use Email OTP:**
  - Workflow A (`DELIVER_BY_DONOR`): Institution requests OTP -> 6-digit CSPRNG OTP (`crypto.randomInt`) hashed with HMAC-SHA256 (`otpHash`, `select: false`), `10m` TTL, `60s` resend cooldown, max `5` sends per `15m`, max `5` verification attempts -> emailed to **Donor**. Institution enters OTP + checks welfare acknowledgement -> `COMPLETED` / `RECEIPT_CONFIRMED`.
  - Workflow B (`PICKUP_BY_INSTITUTION`): Donor requests OTP -> emailed to **Institution**. Donor enters OTP + checks welfare acknowledgement -> `COMPLETED` / `RECEIPT_CONFIRMED`.
- **Idempotent Private PDF Receipt:**
  - `ensureDigitalReceiptForTarget` generates one A4 PDF (`HRD-REC-YYYYMMDD-<6char>`) via `pdfkit` containing HRIDAYA branding, Receipt No, Contribution ID, Donor & Institution details, item/quantity/schedule/completion timestamps, and both parties' acknowledgement statements (never OTP values).
  - Stored privately via `savePrivateBinary` (`DONATION_RECEIPT`), downloaded via `GET /api/pickup/:targetType/:targetId/receipt` only by the owning Donor/Restaurant, receiving Institution, or `ADMIN`.

---

## 15. Database Relationships

Key Mongoose collections (`server/src/models` & `server/src/features`):
- `users` (`User`) — Master identity & role (`email` unique, partial `googleId`).
- `donorprofiles` (`DonorProfile`) — `userId -> User` (Aadhaar hash/masked, location).
- `donorcommunities` (`DonorCommunity`) — `creatorId -> User`, `members[].userId -> User`.
- `communitydrives` (`CommunityDrive`) — `communityId -> DonorCommunity`, `targetInstitutionId -> Institution`, `creatorId -> User`.
- `institutions` (`Institution`) — `representatives[] -> User`, `representativeProfile.userId -> User`, `verificationTracking.assignedOfficerId -> User`, `geoLocation` 2dsphere index.
- `institutiondocuments` (`InstitutionDocument`) — `ownerUserId -> User`, `institutionId -> Institution`, `gridFsFileId`.
- `needs` (`NeedModel`) — `institutionId -> Institution`, `createdByUserId -> User`, `targetRestaurantId -> Restaurant`, embedded `items[]`.
- `donations` (`Donation`) — `donorId -> User`, `institutionId -> Institution`, `needId -> NeedModel`, `needItemId`, `communityId -> DonorCommunity`, embedded `pickupCoordination` (`deliveryVerification`, `digitalReceipt`), `utilisationReservations[]`.
- `specialoccasionrequests` (`SpecialOccasionRequest`) — `donorId -> User`, `institutionId -> Institution`.
- `restaurants` (`Restaurant`) — `userId -> User`, `reviewedBy -> User`, private FSSAI/ID metadata.
- `foodoffers` (`FoodOffer`) — `restaurantId -> Restaurant`, `restaurantUserId -> User`, `acceptedInstitutionId -> Institution`, `targetNeedId -> NeedModel`, embedded `pickupCoordination`.
- `inspectionassignments`, `inspectionvisits`, `inspectionevidences`, `inspectionreports` — Link `institutionId -> Institution` and `officerId -> User`.
- `utilisationreports`, `donationimpactupdates`, `verificationpartners`, `impactverificationassignments`, `utilisationconcerns` — ImpactTrack & Share Impact collections linked to `Donation` and `Institution`.
- `notifications` (`Notification`) — `recipientUserId -> User`, unique `(recipientUserId, eventKey)`, 90-day TTL index.
- `supporttickets` & `platformcomplaints` — Support and Admin complaint tracking.

---

## 16. API Connectivity

| Domain | Base Mount (`server/src/app.ts`) | Primary Consumers |
| :--- | :--- | :--- |
| Auth & Session | `/api/auth` | `client`, `admin-portal`, `field-officer-portal` |
| Donor & Communities | `/api/donor`, `/api/needs`, `/api/donations`, `/api/communities` | `client` (`DONOR`, `COMMUNITY_REPRESENTATIVE`) |
| Restaurants & Food Offers | `/api/restaurants`, `/api/food-offers` | `client` (`RESTAURANT_REPRESENTATIVE`, `INSTITUTION_REPRESENTATIVE`) |
| Institutions & Verification | `/api/institutions`, `/api/verification`, `/api/verification-partners` | `client` (`INSTITUTION_REPRESENTATIVE`, `DONOR`), `admin-portal`, `field-officer-portal` |
| Pickup, OTP & Receipts | `/api/pickup` | `client` (`DONOR`, `COMMUNITY_REPRESENTATIVE`, `RESTAURANT_REPRESENTATIVE`, `INSTITUTION_REPRESENTATIVE`, `ADMIN` for `/receipt`) |
| Admin Portal | `/api/admin` | `admin-portal` (`ADMIN`) |
| Field Officer Portal | `/api/field-officer` | `field-officer-portal` (`VERIFICATION_OFFICER`) |
| Notifications & Support | `/api/notifications`, `/api/support` | All portals |

---

## 17. Status Transition Tables

### 17.1 Institution Verification (`Institution.verificationStatus`)
- `NOT_SUBMITTED` -> `PENDING` (Institution submits onboarding) -> `UNDER_REVIEW` (Admin opens review / assigns Officer) -> `APPROVED` or `REJECTED` (Admin final decision).
- **Unsafe transition blocked:** Field Officers cannot transition `verificationStatus` directly.

### 17.2 Institutional Needs (`NeedModel.status`)
- `ACTIVE` -> `PARTIALLY_FULFILLED` (partial receipt settlement) -> `FULFILLED` (`fulfilledQuantity >= quantityRequired && reservedQuantity === 0`), or `EXPIRED` (`expireOverdueNeeds` past `requiredByDate`), or `CLOSED` (Institution closes manually).

### 17.3 Donor Contributions (`Donation.status`)
- `SUBMITTED` -> `ACCEPTED` (Institution accepts, reserves capacity) or `REJECTED` (Institution rejects with reason) or `CANCELLED` (pre-handover only).
- `ACCEPTED` -> `DELIVERED` / `RECEIPT_CONFIRMED` (upon OTP verification or receipt confirmation).
- **Unsafe transitions blocked:** Cannot accept twice (`409`), cannot cancel after `OUT_FOR_DELIVERY` / `PICKUP_INITIATED` (`409`), Donor cannot self-confirm receipt (`403`).

### 17.4 Restaurant Food Offers (`FoodOffer.offerStatus`)
- `DRAFT` -> `PUBLISHED` (only if `ELIGIBLE`) -> `ACCEPTED` (atomic institution claim) -> `PICKUP_SCHEDULED` -> `IN_TRANSIT` -> `DELIVERED` -> `RECEIPT_CONFIRMED`; or `REJECTED` / `CANCELLED` / `EXPIRED`.

### 17.5 Mutual Pickup Coordination (`pickupCoordination.status`)
- `NOT_SCHEDULED` -> `PROPOSED` / `RESCHEDULE_REQUESTED` -> `CONFIRMED` or `REJECTED`.
- Pre-handover (`NOT_SCHEDULED` | `PROPOSED` | `CONFIRMED`) -> `OUT_FOR_DELIVERY` (Self-Delivery) or `PICKUP_INITIATED` (Institution Pickup) -> `COMPLETED` (after OTP verification + welfare acknowledgement).

---

## 18. Notifications and Communication

- **In-App Notifications (`notifications` collection):** Created via `createNotificationSafe` and `notifyInstitutionRepresentatives` across contribution submission/acceptance/rejection/cancellation, pickup proposals/responses/stages, OTP requests, receipt generation, inspection assignment/reschedule/report submission, Share Impact, and ImpactTrack updates. Polled via `GET /api/notifications` and surfaced in `NotificationBell` + `ToastProvider`.
- **Transactional Email (`emailDeliveryStore`):** Account verification OTP/links, Support Ticket alerts, and Handover Verification OTPs (never exposed in API responses, notifications, or logs).

---

## 19. Missing or Disconnected Workflows

1. **Community Drive -> Institutional Need Auto-Fulfilment:** `CommunityDrive` tracks `collectedItems` locally and marks `COMPLETED`, but does not automatically create a `Donation` against the target `Institution` / `NeedModel` upon completion (**Partially implemented**).
2. **`PlatformComplaint` Submission UI:** `admin.routes.ts` exposes `GET /api/admin/complaints` (`PlatformComplaint` model), whereas user-submitted issues in the UI use `/api/support/tickets` (`SupportTicket`) and ImpactTrack concerns use `/api/donations/:id/utilisation-concerns` (**Partially implemented** — complaint creation is not exposed via a separate `/complaints` endpoint).
3. **Standalone Institution-Initiated Rejection of Already-Accepted Food Offer:** Covered by `PATCH /api/institutions/food-offers/:offerId/cancel` before receipt confirmation, while `reject` applies prior to acceptance.

---

## 20. Security and Permission Issues

- **Verified Strong Controls:**
  - `authenticate` checks live DB `isActive` and `emailVerified` on every request (`401`/`403`).
  - `ADMIN` and `VERIFICATION_OFFICER` public registration via `/api/auth/register` is blocked (`403`).
  - Private documents, evidence, and PDF receipts are stored in GridFS/local private storage and streamed only after role & ownership checks.
  - Handover OTPs use CSPRNG (`crypto.randomInt`), HMAC-SHA256 hashing (`select: false`), `10m` TTL, `60s` resend cooldown, 5-attempt lockout, and single-use invalidation.
- **Minor Hardening Recommendations:**
  - Ensure `MONGODB_URI`, `JWT_SECRET`, and `SMTP_*` credentials are rotated outside development environments and never committed.
  - Add automated periodic cron/worker execution for `expireOverdueNeeds` in addition to lazy expiration on read/list endpoints.

---

## 21. End-to-End Testing Scenarios

Verified in `server/tests/` (`npm test` — 202/202 passing tests across 33 suites, including):
1. **Institution Verification:** Onboarding with 3 private documents -> Admin assigns Officer -> Officer completes checklist & evidence -> Report submitted -> Admin approves -> Institution unlocks Needs (`tests/institution/i-institution.test.ts`, `tests/admin/a-admin.test.ts`, `tests/fieldOfficer.test.ts`).
2. **Multi-Donor & Multi-Item Fulfilment:** Concurrent pledges, atomic reservation, over-fulfilment `409` block, cancellation capacity release, and settlement (`tests/integration-workflows.test.ts`, `tests/donor/d-donor.test.ts`).
3. **Restaurant Safety & Matching:** Ineligible food blocked from matching; eligible food scored and matched (`tests/restaurant.test.ts`, `tests/restaurant/r-food-offers.test.ts`).
4. **Mutual Pickup, OTP Verification & PDF Receipt:** Workflow A (`DELIVER_BY_DONOR`) & Workflow B (`PICKUP_BY_INSTITUTION`) mandatory checkboxes, OTP email delivery, wrong/expired/reused/rate-limited OTP checks, post-travel cancellation `409` block, private PDF receipt download by both parties (`tests/deliveryWorkflow.test.ts`, `tests/integration-workflows.test.ts`).

---

## 22. Implementation Gaps and Recommendations

1. **Bridge Community Drives to `Donation` Creation:** Add an optional "Convert Completed Drive to Institutional Contribution" action in `d-drive-detail.tsx` + `d-donor.service.ts` so drive inventory seamlessly enters Institution acceptance, pickup coordination, and digital receipting.
2. **Unify `PlatformComplaint` & `SupportTicket`:** Either deprecate the legacy `PlatformComplaint` read-only model or expose a unified Admin Support & Complaints view backed by `SupportTicket` + `UtilisationConcern`.
3. **Scheduled Need/Offer Expiry Worker:** Run a lightweight server interval/cron for `expireOverdueNeeds` and expired `FoodOffer` sweep so expiry notifications fire proactively even without dashboard traffic.
