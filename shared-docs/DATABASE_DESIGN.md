# HRIDAYA — Database Design

> **Document Status:** Updated — Donor, Need, Community & Donation Schemas Implemented  
> **Database:** `hridaya_db` (MongoDB Atlas via Mongoose)

---

## 1. Initial Proposed Collections

1. **`User`** — Represents all authenticated platform accounts (individual donors, apartment/community group coordinators, restaurant/hotel representatives, institution representatives, field verification officers, and platform administrators).
2. **`Institution`** — Represents orphanages, old-age homes, and care institutions seeking support, including profile metadata, location, approval status, and private references to verification documents.
3. **`Verification`** — Represents the physical verification lifecycle for an `Institution`, capturing application review, officer assignment, scheduled visit(s), rescheduling/reinspection history, inspection report details, and final admin decision.
4. **`Need`** — Represents a resource requirement published by an approved `Institution` (e.g., groceries, clothing, stationery, medicines, food requirements, or *Celebrate with Purpose* requests), including target quantity and backend-managed remaining quantity.
5. **`Donation`** — Represents a contribution commitment from a donor (`User`) toward a specific `Need`, enabling multi-donor fulfilment of a single need.
6. **`FoodOffer`** — Represents a time-sensitive surplus-food listing published by a restaurant or hotel `User`, including food details, safety/eligibility attributes, quantity, and collection window.
7. **`Match`** — Represents an explainable, rule-based pairing recommendation connecting an eligible `FoodOffer` with a candidate `Institution` (and/or its relevant `Need`), storing the normalized factor breakdown, composite score, and institution response.
8. **`Fulfilment`** — Represents the operational pickup, delivery, and receipt-confirmation tracking lifecycle for an accepted `Donation` or `Match`.

---

## 2. Entity Relationships

```mermaid
erDiagram
    User ||--o| Institution : "manages / represents"
    User ||--o{ Donation : "submits"
    User ||--o{ FoodOffer : "publishes (restaurant)"
    User ||--o{ Verification : "reviews / inspects (admin / officer)"

    Institution ||--o{ Verification : "undergoes"
    Institution ||--o{ Need : "publishes (when approved)"
    Institution ||--o{ Match : "receives recommendations"

    Need ||--o{ Donation : "fulfilled by multiple"

    FoodOffer ||--o{ Match : "generates"

    Donation ||--o| Fulfilment : "tracked by"
    Match ||--o| Fulfilment : "tracked by (when accepted)"
```

### Relationship Summary

- **`User` ↔ `Institution`:** An institution account (`User`) represents an `Institution` profile. Admin and field officer `User` accounts review and conduct `Verification`.
- **`Institution` → `Verification` (1-to-many):** An institution may have one active verification record or multiple verification/reinspection cycles over time.
- **`Institution` → `Need` (1-to-many):** An institution can create and publish `Need` records **only after** its `Institution` verification status is approved.
- **`Need` → `Donation` (1-to-many):** A single `Need` can receive multiple `Donation` contributions from multiple donors (`User`) until its remaining quantity reaches zero.
- **`User` (Restaurant/Hotel) → `FoodOffer` (1-to-many):** Hospitality partners publish `FoodOffer` entries.
- **`FoodOffer` → `Match` (1-to-many):** Eligible food offers are evaluated against eligible `Institution` profiles/needs to produce explainable `Match` recommendations.
- **`Donation` / Accepted `Match` → `Fulfilment` (1-to-1):** Accepted contributions enter `Fulfilment` tracking for pickup arrangement, delivery, and receipt confirmation.

---

## 3. Core Business Rules & Invariants

1. **Institution Approval Gate:**  
   An `Institution` **must be approved** through the physical verification workflow before it is permitted to publish public `Need` entries.

2. **Multi-Donor Fulfilment of a Single Need:**  
   One `Need` can be linked to multiple `Donation` records from different donors (including individuals and apartment/community groups).

3. **Backend-Controlled Remaining Quantity:**  
   A `Need`'s remaining quantity must be calculated, validated, and updated exclusively by backend business logic—never trusted from client requests. A `Need` transitions to fulfilled only when remaining quantity reaches zero, and contributions must be protected against over-fulfilment.

4. **Pre-Match Food Eligibility Check:**  
   Every `FoodOffer` must pass food safety, completeness, and expiry/collection-window eligibility checks **before** entering the matching/scoring pipeline. Ineligible offers must never generate `Match` recommendations.

5. **Explainable Matching Recommendations:**  
   Every `Match` recommendation must persist/expose an explainable breakdown (factor scores, weights, and human-readable reasoning) rather than an opaque score. See [MATCHING_LOGIC.md](MATCHING_LOGIC.md).

6. **Privacy of Institution Documents:**  
   Verification documents submitted by institutions (registration certificates, identity/address proofs, inspection attachments) **must remain private** in restricted storage and referenced securely by the backend. They must never be exposed on public endpoints or to unauthenticated/unauthorized users.

7. **Traceability of Critical Status Changes:**  
   Important state transitions—including `Verification` assignments/decisions, `Institution` approval status changes, `Need` publication/fulfilment, `FoodOffer` eligibility decisions, `Match` responses, and `Fulfilment` status updates—must be traceable (recording who triggered the transition, previous/new status, and timestamp).

---

## 4. Implemented Donor Domain Mongoose Collections (`server/src/features/donor/`)

- **`DonorNeed`** (`donorneeds` collection, `d-need.model.ts`):
  - Fields: `institutionId` (ref `Institution`, indexed), `institutionName`, `institutionType` (`ORPHANAGE | OLD_AGE_HOME`), `city`, `area`, `distanceKm`, `title`, `category`, `description`, `urgency` (`LOW | MEDIUM | HIGH | CRITICAL`), `unit`, `requiredQuantity`, `remainingQuantity` (initialized from `requiredQuantity` if omitted; validated `<= requiredQuantity`), `status` (`OPEN | FULFILLED`), `occasionTag`, `occasionType`, `isActive`, `timestamps`.
  - Indexes: `{ institutionId: 1 }`, `{ status: 1, isActive: 1, urgency: 1, createdAt: -1 }`, `{ institutionId: 1, status: 1 }`, `{ category: 1 }`.
- **`DonorCommunity`** (`donorcommunities` collection, `d-community.model.ts`):
  - Fields: `name`, `area`, `city`, `description`, `creatorId` (ref `User`), `creatorName`, `members` (`userId` ref `User`, `name`, `role`: `CREATOR | ADMIN | MEMBER`, `status`: `PENDING | ACTIVE | REJECTED | REMOVED`, `joinedAt`, `joinedAtLabel`), `activities`, `isActive`, `timestamps`.
  - Indexes: `{ isActive: 1, createdAt: -1 }`, `{ creatorId: 1 }`, `{ 'members.userId': 1 }`, `{ city: 1, area: 1 }`.
- **`DonorDonation`** (`donordonations` collection, `d-donation.model.ts`):
  - Fields: `donorId` (ref `User`, always derived from JWT), `actualDonorName`, `needId` (ref `DonorNeed`), `needTitle`, `category`, `institutionId` (ref `Institution`), `institutionName`, `institutionAddress`, `quantity`, `unit`, `contributionType` (`INDIVIDUAL | COMMUNITY`), `communityId` (optional ref `DonorCommunity`), `communityName`, `status` (`SUBMITTED | ACCEPTED | IN_TRANSIT | RECEIVED | CANCELLED`), `method`, `scheduledDateLabel`, `scheduledTimeSlot`, `submittedAtLabel`, `receivedAtLabel`, `receiptRemarks`, `note`, `timestamps`.
  - Indexes: `{ donorId: 1, createdAt: -1 }`, `{ communityId: 1, contributionType: 1, createdAt: -1 }`, `{ needId: 1, createdAt: -1 }`, `{ institutionId: 1 }`.
- **`DonorProfile`** (`donorprofiles`), **`CommunityDrive`** (`communitydrives`), **`SpecialOccasionRequest`** (`specialoccasionrequests`): supporting donor onboarding, community drives, and occasion visit requests.

---

## 5. Admin & Verification Collections (`hridaya_db`, `server/src/features/admin/`)

- **`Restaurant`** (`restaurants` collection, `a-restaurant.model.ts`):
  - Reuses existing `restaurants` collection (`userId`, `restaurantName`, `businessType`, `ownerName`, `mobileNumber`, `city`, `state`, `fssaiNumber`, `fssaiCategory`, `privateDocuments`, `applicationStatus`: `SUBMITTED | PENDING | UNDER_REVIEW | CORRECTIONS_REQUIRED | APPROVED | REJECTED`, `submittedAt`, `timestamps`).
- **`InstitutionDocRecord`** (`institutiondocuments` collection, `a-institution-doc.model.ts`):
  - Private document metadata (`ownerUserId`, `institutionId`, `category`, `originalFileName`, `storageKey`, `storageDriver`, `mimeType`, `sizeBytes`, `sha256`).
- **`InspectionAssignment`** (`inspectionassignments` collection), **`InspectionReport`** (`inspectionreports` collection), **`FieldOfficerMeta`** (`fieldofficermetas` collection), **`AdminAuditLog`** (`adminauditlogs` collection) in `a-inspection.models.ts`:
  - Manage Field Officer assignments, generated inspection reports (`reportCode`, `verifiedCapacity`, ratings, `checklistItems`, `recommendation`), and immutable Admin decision audit logs.
- **`FoodOffer`** (`foodoffers` collection) and **`PlatformComplaint`** (`complaints` collection) in `a-operations.models.ts`.
