# HRIDAYA — Institution Incoming Contributions & Donor Integration Contract

> **Owner:** Developer 3 (Institution Workflow — Orphanages & Old-Age Homes)  
> **Scope:** Incoming Contributions Review, Accept/Reject Lifecycle, Quantity Reservation & Shared Contract

---

## 1. Developer 1 (Donor) Integration Audit Status

Inspected remote branches via `git fetch --all --prune`:
- `origin/salaar` branch does **not** exist in GitHub remotes.
- `origin/feature/frontend`, `origin/feature/backend`, and `origin/develop` currently contain no shared `Donation` Mongoose model, donor contribution API (`/api/donations`), or donor/restaurant dashboard files.

**Integration Decision:**
- No competing `Donation` Mongoose model was created in `server/src/models/`.
- Institution contribution endpoints operate directly on the shared `donations` MongoDB collection using the agreed contract below so Developer 1's upcoming `POST /api/donations` and `GET /api/donations/my` work integrates cleanly without schema conflicts.
- In live operational mode, `/api/institutions/contributions` returns genuine backend records only (`[]` when empty; zero fabricated demo transactions).

---

## 2. Shared `donations` Collection Contract & Distinct Lifecycle

### Agreed Document Fields
- `donorId`: `ObjectId` (reference to `User`) — *never expose donor email/phone unnecessarily to institutions*
- `donorName`: `string` (permitted display attribution, or community/restaurant attribution)
- `institutionId`: `ObjectId` (reference to `Institution`, validated against authenticated representative)
- `needId`: `ObjectId` (reference to `Need` in `needs`)
- `sourceType`: `'INDIVIDUAL' | 'COMMUNITY' | 'RESTAURANT'` (also falls back from `contributionType` if supplied by legacy test records)
- `communityId`: `ObjectId | null` (set when `sourceType === 'COMMUNITY'`, subject to active community membership validation in donor service)
- `communityName`: `string | null` (permitted community group attribution)
- `quantity`: `number` (`> 0`)
- `unit`: `string`
- `status`: `'SUBMITTED' | 'ACCEPTED' | 'REJECTED' | 'PICKUP_ARRANGED' | 'DELIVERED' | 'RECEIPT_CONFIRMED' | 'CANCELLED'`
- `createdAt`, `updatedAt`: `Date`
- Lifecycle audit fields:
  - `acceptedAt`: `Date | null`
  - `rejectedAt`: `Date | null`
  - `rejectionReason`: `string | null`
  - `reviewedByUserId`: `ObjectId | null`
  - `pickupDetails`: optional object/note (`scheduledDate`, `timeWindow`, `method`, `notes`)
  - `deliveredAt`: `Date | null`
  - `receivedQuantity`: `number | null`
  - `receiptConfirmedAt`: `Date | null`

### Distinct Lifecycle Rules
1. **`SUBMITTED`:** Donor submitted pledge; does **not** change `Need.fulfilledQuantity` or `Need.remainingQuantity`.
2. **`ACCEPTED`:** Institution reviewed and accepted; **reserves** `quantity` in `Need.reservedQuantity` after atomically verifying `quantityRequired - fulfilledQuantity - reservedQuantity >= contribution.quantity`. Acceptance does **not** mark receipt or increment `Need.fulfilledQuantity`.
3. **`REJECTED`:** Institution rejected a `SUBMITTED` contribution with mandatory `rejectionReason`. Blocked once accepted or already rejected.
4. **`PICKUP_ARRANGED` -> `DELIVERED` -> `RECEIPT_CONFIRMED`:** Future Day 4+ fulfilment stages that verify physical receipt (`receivedQuantity`) and then convert reserved quantity into `fulfilledQuantity` / reduced `remainingQuantity`.

---

## 3. Institution API Endpoints (`/api/institutions`)

All routes require `authenticate`, active `INSTITUTION_REPRESENTATIVE`, onboarded `APPROVED` institution context, and strict `institutionId` ownership matching.

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/institutions/contributions` | List institution-owned contributions with filter tabs (`ALL`, `PENDING_REVIEW`, `ACCEPTED`, `REJECTED`, `IN_FULFILMENT`, `COMPLETED`) and counts |
| `GET` | `/api/institutions/contributions/:contributionId` | Inspect full safe contribution details, lifecycle status, and linked need snapshot |
| `PATCH` | `/api/institutions/contributions/:contributionId/accept` | Atomically accept a `SUBMITTED` contribution and reserve capacity on its linked `Need` |
| `PATCH` | `/api/institutions/contributions/:contributionId/reject` | Reject a `SUBMITTED` contribution with required `rejectionReason` (`5–400` chars) |
| `PATCH` | `/api/institutions/contributions/:contributionId/delivery` | Record delivery arrival (`ACCEPTED` / `PICKUP_ARRANGED` → `DELIVERED`) without confirming receipt |
| `PATCH` | `/api/institutions/contributions/:contributionId/confirm-receipt` | Confirm physical receipt (`receivedQuantity`), release reserved quantity, and increment `Need.fulfilledQuantity` atomically |
| `PATCH` | `/api/institutions/profile` | Save validated operational institution/representative contact updates (`APPROVED` only) |
| `GET` | `/api/institutions/history` | Fetch persisted completed needs, finalized contributions, and real chronological timeline events |
