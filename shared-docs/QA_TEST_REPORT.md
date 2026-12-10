# HRIDAYA — Integration QA Test Report

**Date:** 2026-12-10  
**Tested Git Branch:** `integration/hridaya-all-modules`  
**Tested Base Commit:** `8039a487398036598bd87c8513af8379577fba7e` (`8039a48`, uncommitted integration changes on working tree)  
**Test Databases:** Isolated `hridaya_test` (production Atlas `hridaya_db` preserved unmodified; baseline & post-run counts matched `users: 10, institutions: 1, restaurants: 2, donorprofiles: 1`, `testEmails: 0`).

---

## 1. Test Environment & Test-Only Identities

- **Backend:** Express + TypeScript (`server/src/app.ts`) running with `NODE_ENV=development` and `DEV_TEST_MODE=true` against isolated MongoDB `hridaya_test`.
- **Frontend:** React + Vite (`client/src/App.tsx`) built and served during live headless Chrome verification (`VITE_ENABLE_DEV_TEST_HINTS=true`).
- **Test-only identities (synthetic `hridaya_test` records only — zero production credentials or PII):**
  - QA Donor: `qa.donor@hridaya.test` (`DONOR`, active).
  - QA Institutions: `qa.institution@hridaya.test` (`APPROVED`, active), `qa.institution.pending@hridaya.test` (`PENDING`, blocked `403`), `inst2.race@hridaya.test` (`APPROVED`, concurrency peer).
  - QA Restaurants: `qa.restaurant@hridaya.test` (`APPROVED`, active), `qa.restaurant.pending@hridaya.test` (`SUBMITTED`, blocked `403`), `rest2.race@hridaya.test` (`APPROVED`, isolation/race peer).

---

## 2. Automated Backend & Frontend Regression Results

| Check | Command | Outcome | Counts / Evidence |
|---|---|---|---|
| **Backend Test Suite** | `cd server; npm test` | **PASS** | `105` tests across `22` suites (`31` top-level subtests): `105` passed, `0` failed, `0` skipped (`8452.87ms`), covering `models.test.ts`, `auth.test.ts`, `i-institution.test.ts`, `d-donor.test.ts`, `restaurant.test.ts`, `r-food-offers.test.ts` |
| **Backend Build** | `cd server; npm run build` | **PASS** | `tsc` exited `0` |
| **Frontend Build** | `cd client; npm run build` | **PASS** | `tsc -b && vite build` transformed `1769` modules in `8.63s`, exited `0` |

---

## 3. Cross-Module Persistence, Concurrency, Eligibility & 3-Dashboard Verification (`hridaya_test`)

1. **Restaurant Central `+` Button & FoodOffer Persistence:**
   - Logged in as `qa.restaurant@hridaya.test` via `/login` (`Development QA Mode Active (hridaya_test)` selector confirmed without exposing passwords).
   - Clicked desktop `+` button (`button[aria-label="Donate surplus food"]`) → opened `/restaurant/offers/new`, submitted `Fresh Vegetable Biryani & Raita` (`30 Meals`, `COOKED_MEALS`, `HOT_HELD` `65 °C`), confirmed `Published & Verified` + `ELIGIBLE` + MongoDB persistence (`offerStatus: 'PUBLISHED'`, `remainingQuantity: 30`), reloaded `/restaurant/donations` cleanly (`1` document in `foodoffers`, zero duplicates).
   - Verified mobile `+` button at `390×844` navigates cleanly to `/restaurant/offers/new`.
2. **Food Eligibility Rules (`r-food-eligibility.service.ts`):**
   - Verified expired offers rejected (`400 FOOD_OFFER_INELIGIBLE`), `quantity <= 0` rejected (`400`), incomplete `COOKED_MEALS` drafts remain non-`ELIGIBLE` (`PENDING_CHECK`/`INELIGIBLE`), unsafe items marked `INELIGIBLE`, and `/api/institutions/food-offers` + `/api/food-offers/:id/matching-needs` exclude `INELIGIBLE` offers completely.
3. **Institution Discovery, Atomic Acceptance & Receipt Confirmation:**
   - Verified `qa.institution@hridaya.test` discovered `Fresh Vegetable Biryani & Raita` on `/institution/offers`, accepted it (`ACCEPTED`, `acceptedInstitutionId` recorded, `remainingQuantity: 0`), scheduled pickup (`PICKUP_SCHEDULED`), and confirmed physical receipt (`30 Meals` → `RECEIPT_CONFIRMED`).
   - Verified `qa.restaurant@hridaya.test` saw `Physical Receipt Confirmed (30 meals)` and receipt notes across hard `Page.reload()`.
   - Verified `inst2.race@hridaya.test` second accept returned `409`, and parallel `Promise.all` acceptance on `Packed Veg Sandwiches` returned `[200, 409]` without over-allocation; explicit `Idempotency-Key` replay returned `200` with identical offer ID.
4. **Authorization & Development Test Mode Security Guards:**
   - Verified pending QA accounts (`qa.institution.pending`, `qa.restaurant.pending`) remain `403` on operational routes; `/api/dev-test/*` returns `404` when `DEV_TEST_MODE` is inactive; Donors blocked (`403`) from FoodOffer acceptance/receipt; cross-restaurant reads/updates and cross-institution pickups blocked (`403`).
5. **Donor & Institution Regression:**
   - Verified `50 kg Toor Dal` institutional Need + Donor Option A (`NEED_FULFILMENT`) + Donor Option B (`DIRECT_OFFER`) still succeed without altering `Need` quantities during FoodOffer workflows.

---

## 4. Browser & Responsive Verification (Headless Chrome)

- **Restaurant (`/restaurant`, `/restaurant/offers/new`, `/restaurant/donations`, `/restaurant/offers/:id`):** Verified at `1440×900`, `768×1024`, `390×844` + reloads (`ALL_RESTAURANT_AND_3DASHBOARD_E2E_PASS`).
- **Institution (`/institution/dashboard`, `/institution/offers`):** Verified discovery, acceptance, pickup scheduling, receipt confirmation, reloads, and `390×844` mobile layout.
- **Donor (`/donor`):** Verified at `768×1024` & `390×844` alongside Option A & Option B workflows.
- **Diagnostics Across All Tested Viewports & Reloads:**
  - Browser console errors: `0`
  - Uncaught page exceptions: `0`
  - Failed API requests (`status >= 400` in browser): `0`
  - Horizontal overflow (`scrollWidth > innerWidth + 2`): `0` across Desktop, Tablet, and Mobile.

---

## 5. Production Atlas Safety Verification

- Zero synthetic QA accounts or records written to `hridaya_db` (`0` `hridaya.test` emails; `users: 10, institutions: 1, restaurants: 2, donorprofiles: 1` matched before and after all QA runs).
