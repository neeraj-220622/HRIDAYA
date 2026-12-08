# HRIDAYA — Core Workflows

> **Document Status:** Day 3 Updated (Authentication Flow Added; Domain Workflows A–E Pending Implementation)  
> **Important Note:** Exact status enums, state-machine transition guards, and error behaviors for domain workflows A–E **will be finalised and agreed upon by the team before implementation**.

---

## Authentication & Role Access Workflow (Day 3 Implemented)

```mermaid
flowchart LR
    A["Visitor on / or /register"] --> B["Submit Registration (name, email, phone, password, public role)"]
    B -->|201 Created (No JWT)| C["Proceed to /login"]
    C --> D["Submit Login (email, password)"]
    D -->|200 OK + JWT| E["In-Memory Auth Session (AuthContext)"]
    E --> F["Protected Request (Bearer Token)"]
    F --> G{"authenticate + DB Check (isActive, current role)"}
    G -->|Deleted / Inactive / Invalid JWT -> 401| H["Clear Session & Redirect /login"]
    G -->|Active User| I{"authorizeRoles Check"}
    I -->|Role Forbidden -> 403| J["Preserve Session & Show Permission Error"]
    I -->|Role Allowed -> 200| K["Access Granted"]
```

### Flow Steps & Rules

1. **Public Registration (`POST /api/auth/register`):** Only `DONOR`, `COMMUNITY_REPRESENTATIVE`, `RESTAURANT_REPRESENTATIVE`, and `INSTITUTION_REPRESENTATIVE` are permitted; `ADMIN` and `VERIFICATION_OFFICER` are rejected (`400`). Registration creates the user with a `bcryptjs`-hashed password and returns safe user fields **without issuing a JWT**, guiding the user to log in.
2. **Login (`POST /api/auth/login`):** Validates credentials and checks `isActive === true`. On success, issues a signed JWT (`sub` = user ID, `role` = current role) and returns `{ user, token }`.
3. **In-Memory Session (`AuthContext`):** Frontend stores `user` and `token` strictly in React state (memory only) and attaches `Authorization: Bearer <token>` on Axios requests. Browser refresh resets the session by design for the current prototype.
4. **Token & Role Verification (`authenticate` + `authorizeRoles`):** Protected backend routes verify the JWT signature/expiry **and** query MongoDB (`role`, `isActive`). Deleted or deactivated accounts are rejected with `401` (clearing frontend session), whereas insufficient current database roles return `403` (preserving frontend session).

---

## A. Institution Verification Workflow

Physical verification ensures only genuine care institutions (orphanages, old-age homes, and verified care facilities) can publish public resource needs.

```mermaid
flowchart LR
    A["Application Submitted"] --> B["Admin Review"]
    B --> C["Officer Assignment"]
    C --> D["Visit Coordination"]
    D --> E["Physical Inspection"]
    D -.->|Reschedule Visit| D
    E --> F["Inspection Report"]
    F --> G["Admin Approval / Rejection"]
    G -.->|Reinspection Requested| C
```

### Flow Steps

1. **Application Submitted:** Institution registers and uploads required verification documents (stored privately).
2. **Admin Review:** Platform administrator reviews completeness and initial authenticity of the submission.
3. **Officer Assignment:** Administrator assigns a field verification officer to the application.
4. **Visit Coordination:** Officer and institution coordinate a scheduled date/time for the physical visit. **Rescheduling** must be supported if either party cannot complete the visit as initially planned.
5. **Physical Inspection:** Assigned officer conducts the on-site physical verification.
6. **Inspection Report:** Officer submits structured physical inspection observations and verification findings.
7. **Admin Approval / Rejection:** Administrator evaluates the inspection report and records approval or rejection. **Reinspection** must be supported when follow-up verification or corrective action is needed before final approval.

---

## B. Needs Management Workflow

Only verified and approved institutions may publish public needs.

```mermaid
flowchart LR
    A["Approved Institution"] --> B["Create Need"]
    B --> C["Publish Need"]
    C --> D["Donors Browse Need"]
```

### Flow Steps

1. **Approved Institution:** Backend confirms the institution's verification status is approved.
2. **Create Need:** Institution specifies item category, description, required quantity, urgency, and optional occasion context (e.g., *Celebrate with Purpose* or clothing drive alignment).
3. **Publish Need:** Need becomes visible to donors on the platform with an initial remaining quantity equal to the requested quantity.
4. **Donors Browse Need:** Individual donors and apartment/community groups discover active needs and review remaining quantities.

---

## C. Multi-Donor Fulfilment Workflow

A single published need can be fulfilled collaboratively by multiple donors while maintaining quantity integrity on the backend.

```mermaid
flowchart LR
    A["Need Published"] --> B["Multiple Donors Contribute"]
    B --> C["Backend Updates Remaining Quantity"]
    C -->|Remaining > 0| B
    C -->|Remaining == 0| D["Need Becomes Fulfilled"]
```

### Flow Steps

1. **Need Published:** Need is open for contributions with `remainingQuantity > 0`.
2. **Multiple Donors Contribute:** Multiple donors (individuals or community groups) submit contributions toward the same need.
3. **Backend Updates Remaining Quantity:** Backend validates contribution quantities against current remaining quantity (preventing negative or over-fulfilled values) and atomically updates fulfilled/remaining totals.
4. **Need Becomes Fulfilled:** When `remainingQuantity` reaches `0`, the backend transitions the need to a fulfilled state so no further contributions are accepted for that need.

---

## D. Food Matching Workflow

Surplus food from restaurants and hotels undergoes strict pre-match eligibility filtering before explainable rule-based scoring.

```mermaid
flowchart LR
    A["Restaurant Publishes Offer"] --> B["Eligibility Checks"]
    B -->|Fails Checks| C["Ineligible Offers Excluded"]
    B -->|Passes Checks| D["Eligible Institutions Identified"]
    D --> E["Rule-Based Scoring"]
    E --> F["Recommendations Generated"]
    F --> G["Institution Responds"]
```

### Flow Steps

1. **Restaurant Publishes Offer:** Restaurant/hotel submits surplus-food offer details (food type, quantity, preparation/safety details, location, and collection window).
2. **Eligibility Checks:** System evaluates safety, completeness, freshness/expiry, and collection-window validity.
3. **Ineligible Offers Excluded:** Any unsafe, expired, incomplete, or otherwise ineligible offer is excluded immediately and never enters scoring.
4. **Eligible Institutions Identified:** System identifies verified, active institutions capable of receiving the food offer within practical constraints.
5. **Rule-Based Scoring:** Eligible pairs are scored using the normalized explainable formula defined in [MATCHING_LOGIC.md](MATCHING_LOGIC.md).
6. **Recommendations Generated:** Ranked recommendations with factor breakdowns and explanations are generated.
7. **Institution Responds:** Recommended institutions review the offer details and explanation, then accept or decline the match.

---

## E. Donation Lifecycle Workflow

Tracks the operational handoff of contributions from submission through confirmed receipt.

```mermaid
flowchart LR
    A["Submitted"] --> B["Accepted"]
    B --> C["Pickup Arranged"]
    C --> D["Delivered"]
    D --> E["Receipt Confirmed"]
```

### Flow Steps

1. **Submitted:** Donor commits a contribution (or a matched food offer moves into fulfilment).
2. **Accepted:** Institution (or designated coordinator) accepts the contribution.
3. **Pickup Arranged:** Pickup/drop-off logistics and timing are scheduled.
4. **Delivered:** Contribution reaches the receiving institution.
5. **Receipt Confirmed:** Institution confirms receipt of the items/food, completing the traceable audit trail.

---

## Enum & Transition Governance

- Exact status enum values (e.g., for `Verification`, `Need`, `FoodOffer`, `Match`, and `Fulfilment`), allowed transitions, cancellation/decline paths, and role permissions will be finalized in a dedicated schema/contract review before backend implementation.
