# HRIDAYA — Database Schema

**Canonical Databases:**
- **Production:** `hridaya_db` (MongoDB Atlas — preserved unmodified across integration verification)
- **Automated / QA Isolation:** `hridaya_test`

---

## 1. Mongoose Models & Canonical Collections

| Mongoose Model | Source File | MongoDB Collection | Status / Ownership |
|---|---|---|---|
| `User` | `server/src/models/user.model.ts` | `users` | Shared identity & role store |
| `Institution` | `server/src/models/institution.model.ts` | `institutions` | Shared institution profile & verification tracking |
| `InstitutionDocument` | `server/src/features/institution/i-institution-document.model.ts` | `institutiondocuments` | Institution private document metadata |
| `NeedModel` (`Need`) | `server/src/features/institution/i-need.model.ts` | `needs` | Canonical requirement store shared by Institution & Donor |
| `Donation` | `server/src/models/donation.model.ts` | `donations` | Shared contribution store used by Donor (`d-`) & Institution (`i-`) |
| `Restaurant` | `server/src/models/restaurant.model.ts` | `restaurants` | Restaurant onboarding & approval record |
| `FoodOffer` | `server/src/features/restaurant/r-food-offer.model.ts` | `foodoffers` | Surplus restaurant food offers, explainable eligibility & atomic allocation |
| `DonorProfile` | `server/src/features/donor/d-donor-profile.model.ts` | `donorprofiles` | Donor onboarding & Aadhaar-last4 profile |
| `DonorCommunity` | `server/src/features/donor/d-community.model.ts` | `donorcommunities` | Community circles, memberships & activity logs |
| `CommunityDrive` | `server/src/features/donor/d-drive.model.ts` | `communitydrives` | Community clothing/item drives targeting an Institution |
| `SpecialOccasionRequest` | `server/src/features/donor/d-occasion.model.ts` | `specialoccasionrequests` | Celebrate with Purpose requests targeting an Institution |

> Duplicate legacy Donor collections `donorneeds` and `donordonations` were removed during integration and are **not** used.

---

## 2. Core Entities & Field Summaries

### `User` (`users`)
- Key fields: `name`, `email` (lowercase), `phone`, `passwordHash` (`select: false`, stripped on `toJSON`/`toObject`), `authProvider` (`LOCAL | GOOGLE`), `googleId`, `role` (`DONOR | INSTITUTION_REPRESENTATIVE | RESTAURANT_REPRESENTATIVE | COMMUNITY_REPRESENTATIVE | ADMIN | VERIFICATION_OFFICER`), `isActive`, `timestamps`.
- Indexes: unique `{ email: 1 }`; partial unique `{ googleId: 1 }` where `googleId` is string.

### `Institution` (`institutions`)
- Key fields: `name`, `institutionType` (`ORPHANAGE | OLD_AGE_HOME`), `registrationNumber`, `description`, `contactEmail`, `contactPhone`, `residentCapacity`, nested `address`, `location`, `representatives: ObjectId[] -> User`, `representativeProfile`, `documents`, `verificationStatus` (`NOT_SUBMITTED | PENDING | UNDER_REVIEW | APPROVED | REJECTED`), `verificationTracking` (officer visit & inspection fields), `isActive`, `timestamps`.
- Indexes: partial unique `{ registrationNumber: 1 }` where `registrationNumber` is string.

### `Need` (`needs` — `NeedModel`)
- Key fields: `institutionId` (`ref: 'Institution'`), `createdByUserId` (`ref: 'User'`), `title`, `category` (`NEED_CATEGORIES`), `itemName`, `description`, `additionalDetails`, `quantityRequired`, `fulfilledQuantity` (default `0`), `reservedQuantity` (default `0`), `remainingQuantity`, `unit` (`NEED_UNITS`), `urgency` (`HIGH | MEDIUM | LOW`), `status` (`ACTIVE | PARTIALLY_FULFILLED | FULFILLED | CLOSED`), `requiredByDate`, `closedAt`, `closedByUserId`, `closeReason`, `timestamps`.
- Validation invariant (`pre('validate')`): `fulfilledQuantity + reservedQuantity <= quantityRequired` and `remainingQuantity = max(0, quantityRequired - fulfilledQuantity)`.
- Indexes: `{ institutionId: 1, status: 1, createdAt: -1 }`, plus field indexes on `institutionId`, `status`.

### `Donation` (`donations`)
- Key fields: `donorId` (`ref: 'User'`), `donorName`, `actualDonorName`, `institutionId` (`ref: 'Institution'`), `institutionName`, `institutionAddress`, `donationKind` (`NEED_FULFILMENT | DIRECT_OFFER`, default `'NEED_FULFILMENT'`), `needId` (`ref: 'Need'`, nullable for `DIRECT_OFFER`), `needTitle`, `itemName`, `category` (`FOOD | CLOTHING | GROCERIES | MEDICINE | EDUCATION | HYGIENE | ESSENTIALS | OTHER`), `description`, `preferredDeliveryMethod` (`DELIVER_BY_DONOR | PICKUP_BY_INSTITUTION`), `photoDocument` (`fileName`, `storedFileName`, `mimeType`, `sizeBytes`), `idempotencyKey`, `sourceType` / `contributionType` (`INDIVIDUAL | COMMUNITY | RESTAURANT`), `communityId` (`ref: 'DonorCommunity'`), `communityName`, `foodOfferId`, `quantity`, `unit`, `status` (`SUBMITTED | ACCEPTED | REJECTED | PICKUP_ARRANGED | IN_TRANSIT | DELIVERED | RECEIPT_CONFIRMED | RECEIVED | CANCELLED`), `method` (`DELIVER_BY_DONOR | PICKUP_BY_INSTITUTION | DELIVERY | PICKUP | RESTAURANT_DELIVERY`), `scheduledDateLabel`, `scheduledTimeSlot`, `submittedAtLabel`, `pickupDetails`, `acceptedAt`, `rejectedAt`, `rejectionReason`, `reviewedByUserId`, `deliveredAt`, `receivedQuantity`, `receiptConfirmedAt`, `receiptConfirmedByUserId`, `receivedAtLabel`, `receiptNotes`, `receiptRemarks`, `note`, `timestamps`.
- Indexes:
  - `{ donorId: 1, createdAt: -1 }`
  - Partial unique `{ donorId: 1, idempotencyKey: 1 }` where `idempotencyKey` exists (`string`)
  - `{ communityId: 1, sourceType: 1, createdAt: -1 }`
  - `{ institutionId: 1, status: 1, createdAt: -1 }` (also ensured by `ensureInstitutionIndexes()`)
  - `{ needId: 1, status: 1 }`

### `Restaurant` (`restaurants`)
- Key fields: `userId` (`ref: 'User'`, unique via `{ userId: 1 }`), business info (`restaurantName`, `legalBusinessName`, `businessType`, `ownerName`, `yearEstablished`, `numberOfOutlets`, `description`), contact (`ownerFullName`, `mobileNumber`, `landlineNumber`, `alternateContactPerson`, `alternateContactNumber`), address (`doorNumber`, `street`, `city`, `district`, `state`, `pinCode`, `mapLocation`), compliance (`fssaiNumber`, `fssaiCategory`, `fssaiCertificateDocumentId`, `ownerIdentityDocumentId`, `privateDocuments` stripped on serialization), verification (`applicationStatus`: `SUBMITTED | PENDING_REVIEW | UNDER_REVIEW | CORRECTION_REQUIRED | APPROVED | REJECTED`, `submittedAt`, `reviewedBy`, `reviewedAt`, `rejectionReason`, `correctionMessage`), `timestamps`.
- Indexes: `{ applicationStatus: 1, submittedAt: -1 }`, unique `{ fssaiNumber: 1 }`, unique `{ userId: 1 }`.

### `FoodOffer` (`foodoffers`)
- Key fields: `restaurantId` (`ref: 'Restaurant'`), `restaurantUserId` (`ref: 'User'`), `restaurantName`, `itemName`, `foodCategory` (`COOKED_MEALS | PACKED_FOOD | RAW_INGREDIENTS`), `quantity`, `allocatedQuantity`, `remainingQuantity`, `unit` (`Meals | Kg | Packs`), `description`, `preparedAt`, `availableUntil`, `storageType` (`HOT_HELD | REFRIGERATED | FROZEN | ROOM_TEMPERATURE | AMBIENT_SEALED`), `storageTemperatureCelsius`, `sealedPackaging`, `markedUnsafe`, `pickupAddress`, `pickupWindowLabel`, `preferredDeliveryMethod` (`INSTITUTION_PICKUP | RESTAURANT_DELIVER`), `targetNeedId` (`ref: 'Need'`, nullable), `targetInstitutionId` (`ref: 'Institution'`, nullable), `imageDocument` (`fileName`, `storedFileName`, `mimeType`, `sizeBytes`), `eligibilityStatus` (`PENDING_CHECK | ELIGIBLE | INELIGIBLE`), `ineligibilityReasons`, `eligibilityRuleChecks`, `offerStatus` (`DRAFT | PUBLISHED | ACCEPTED | PICKUP_SCHEDULED | IN_TRANSIT | DELIVERED | RECEIPT_CONFIRMED | REJECTED | CANCELLED | EXPIRED`), `acceptedInstitutionId` (`ref: 'Institution'`, nullable), `acceptedQuantity`, `acceptedAt`, `pickupDetails`, `rejectedByInstitutions`, `receivedQuantity`, `receiptNotes`, `receiptConfirmedAt`, `receiptConfirmedByUserId`, `cancelledAt`, `cancellationReason`, `idempotencyKey`, `timestamps`.
- Validation invariant (`pre('validate')`): `allocatedQuantity + remainingQuantity <= quantity`.
- Indexes: `{ restaurantId: 1, createdAt: -1 }`, `{ eligibilityStatus: 1, offerStatus: 1, availableUntil: 1, remainingQuantity: 1 }`, `{ acceptedInstitutionId: 1, offerStatus: 1, createdAt: -1 }`, partial unique `{ restaurantUserId: 1, idempotencyKey: 1 }`.

---

## 3. Quantity Lifecycle State Machine (`needs` + `donations`)

1. **Need Created:** `quantityRequired = Q`, `fulfilledQuantity = 0`, `reservedQuantity = 0`, `remainingQuantity = Q`, `status = ACTIVE`.
2. **Donor Submits Pledge (`q` units):** Creates `donations` record with `status = SUBMITTED`. Unallocated capacity check verifies `q <= Q - fulfilledQuantity - reservedQuantity`. Need counts do **not** change yet.
3. **Institution Accepts (`q` units):** Atomic conditional `$expr` update adds `q` to `reservedQuantity`. Unallocated capacity decreases by `q` (`remainingQuantity` stays `Q - fulfilledQuantity` until receipt). Contribution status becomes `ACCEPTED`.
4. **Institution Rejects (`SUBMITTED`):** Contribution status becomes `REJECTED`; `reservedQuantity`, `fulfilledQuantity`, and `remainingQuantity` are untouched. *(If rejecting an unreserved `409` or pending item, no capacity leaks.)*
5. **Donor Schedules Pickup:** Contribution status transitions `ACCEPTED` → `PICKUP_ARRANGED` and stores `pickupDetails`. Need quantities remain unchanged (`reservedQuantity` still holds `q`).
6. **Institution Confirms Receipt (`r` units received, `r <= q`):** Contribution status transitions to `RECEIPT_CONFIRMED`; `reservedQuantity` releases `q`, `fulfilledQuantity += r`, `remainingQuantity = max(0, Q - fulfilledQuantity)`, and Need status becomes `PARTIALLY_FULFILLED` or `FULFILLED`.
7. **Direct Donation Offer (`DIRECT_OFFER`) Lifecycle:** Follows `SUBMITTED` → `ACCEPTED` (or `REJECTED` with reason) → `PICKUP_ARRANGED` → `RECEIPT_CONFIRMED` solely on `donations` with `needId = null`; zero `needs` capacity reservation or fulfilment arithmetic occurs.

---

## 4. Entity Relationship Diagram

```mermaid
erDiagram
  USERS ||--o{ INSTITUTIONS : "represents"
  USERS ||--o| RESTAURANTS : "owns application"
  USERS ||--o| DONORPROFILES : "owns profile"
  USERS ||--o{ DONATIONS : "submits (donorId)"
  USERS ||--o{ NEEDS : "creates (createdByUserId)"
  INSTITUTIONS ||--o{ NEEDS : "publishes (institutionId)"
  INSTITUTIONS ||--o{ DONATIONS : "receives (institutionId)"
  INSTITUTIONS ||--o{ INSTITUTIONDOCUMENTS : "stores documents"
  NEEDS ||--o{ DONATIONS : "fulfilled by (needId)"
  RESTAURANTS ||--o{ FOODOFFERS : "publishes (restaurantId)"
  INSTITUTIONS ||--o{ FOODOFFERS : "accepts (acceptedInstitutionId)"
  NEEDS ||--o{ FOODOFFERS : "optionally targets (targetNeedId)"
  DONORCOMMUNITIES ||--o{ DONATIONS : "optionally funds (communityId)"
  INSTITUTIONS ||--o{ COMMUNITYDRIVES : "targeted by"
  INSTITUTIONS ||--o{ SPECIALOCCASIONREQUESTS : "targeted by"
```
