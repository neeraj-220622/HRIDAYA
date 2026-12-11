# HRIDAYA — Known Limitations & Scope Boundaries

This document explicitly lists unimplemented source functionality, inherited contract caveats, and excluded scopes on branch `integration/hridaya-all-modules` so no unbuilt capability is misrepresented as working.

---

## 1. Restaurant Surplus-Food Capabilities & Remaining Boundaries

The Restaurant operational surplus-food pipeline has now been implemented (`FoodOffer` model on `foodoffers`, explainable food eligibility & weighted matching, `/api/food-offers/*`, `/api/institutions/food-offers/*`, Restaurant `+` creation UI, and Institution offer discovery UI). Remaining boundaries:

1. **Configurable Operational Lead Time:** `FOOD_MIN_PICKUP_LEAD_MINUTES` (default `30`) and thermal temperature field requirement (`HOT_HELD` / `REFRIGERATED` / `FROZEN` requires recorded numeric value without asserting universal hardcoded °C cutoffs) are prototype operational configurations documented in `env.ts` and `r-food-eligibility.service.ts` rather than legal food-safety standards.
2. **Restaurant Document Admin Approval Endpoints:** `server/src/routes/restaurant.routes.ts` exposes `GET /api/restaurants/:id/documents/:documentId` for Admin document inspection only; Admin approve/reject/correction endpoints for `Restaurant` records remain out of scope.
3. **Preview Routes (`Demonstration-Only`):** `/institution/dashboard/preview` and `/restaurant/preview` remain non-operational preview/demonstration shells. Real QA verification of operational dashboards requires `APPROVED` accounts (or `DEV_TEST_MODE=true` against isolated `hridaya_test`).

---

## 2. Minor Inherited Serialization & Validation Caveats

- **Donor `GET /api/needs` Response Mapping:** `serializeNeed` (`server/src/features/donor/d-donor.service.ts`) exposes `title` and mapped Donor status (`'OPEN' | 'FULFILLED'`) rather than the raw `itemName` field stored in `needs`.
- **Donor Delivery Notes:** `scheduleDeliverySchema` (`server/src/features/donor/d-donor.validator.ts`) validates `{ method, scheduledDate, scheduledTimeSlot }` only and does not capture free-text `notes` on delivery scheduling (extra keys are stripped by Zod defaults).
- **Pre-Acceptance Multiple Pledges & Idempotency:** `POST /api/donations` (`createDonation`) validates against `quantityRequired - fulfilledQuantity - reservedQuantity` at submission time, allowing multiple distinct donors (or different idempotency keys) to submit `SUBMITTED` pledges until Institution acceptance atomically reserves capacity and rejects excess offers with HTTP `409`. Duplicate submissions sharing an explicit `Idempotency-Key` (or concurrent identical unkeyed calls within the 10-second fallback window) are deduplicated cleanly (`200` `{ deduplicated: true }`).
- **Preview Routes (`Demonstration-Only`):** `/institution/dashboard/preview` (accessible only from pending/under-review institution accounts) and `/restaurant/preview` (dev-mode route) remain demonstration/preview shells by design; real operational features run under `/institution/dashboard`, `/donor`, and `APPROVED` `/restaurant`.

---

## 3. Excluded Admin & Inspection Officer Scope

- Admin verification (`/admin/verification`) and Field Verification Officer (`/officer/verification`) dashboards exist from earlier Institution verification work and were **preserved unmodified**. No cross-module Admin or Officer extensions were added during integration.
