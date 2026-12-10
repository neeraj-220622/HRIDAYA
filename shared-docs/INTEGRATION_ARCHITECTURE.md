# HRIDAYA — Integration Architecture

**Branch:** `integration/hridaya-all-modules` (head `8039a48`)  
**Scope:** Integrated **Donor (`d-`)**, **Restaurant (`r-`)**, and **Institution (`i-`)** dashboards on shared authentication, routing, API mounting, and canonical MongoDB collections. *(Admin and Verification Officer interfaces remain outside this integration scope and untouched.)*

---

## 1. Module Ownership & Feature Folder Structure

| Module | Owner | Naming Prefix | Frontend Directory | Backend Directory / Files | Test Suite |
|---|---|---|---|---|---|
| **Donor** | Developer 1 (`salaar`) | `d-` | `client/src/features/donor/` (`18` files) | `server/src/features/donor/` (`11` files) | `server/tests/donor/d-donor.test.ts` |
| **Restaurant** | Developer 2 (`feature/backend`) | `r-` | `client/src/features/restaurant/` (`33` files) | `server/src/models/restaurant.model.ts`, `middleware/{restaurant,upload}.middleware.ts`, `validators/restaurant.validator.ts`, `services/restaurant.service.ts`, `controllers/restaurant.controller.ts`, `routes/restaurant.routes.ts` | `server/tests/restaurant.test.ts` |
| **Institution** | Developer 3 (`feature/develop`) | `i-` | `client/src/features/institution/` (`42` files) | `server/src/features/institution/` (`21` files) | `server/tests/institution/i-institution.test.ts` |
| **Shared Layer** | Cross-team | — | `client/src/{App.tsx,index.css,context/,routes/,services/,types/,components/auth/,pages/}` | `server/src/{app.ts,config/,controllers/auth.*,middleware/,models/{user,institution,donation}.model.ts,routes/,services/auth.*}` | `server/tests/{models,auth}.test.ts` |

---

## 2. Frontend Architecture & Role-Based Routing

- **Authentication Context & Storage:** `client/src/context/AuthContext.tsx` persists JWT sessions via `sessionStorage` (`hridaya_auth_token`) and hydrates active user state through `GET /api/auth/me`. `AuthContext` also tracks `pendingRestaurantSignup` for multipart Restaurant signup feedback (`markRestaurantApplicationSubmitted`).
- **Role Redirect Resolution (`client/src/routes/roleRedirect.ts`):**
  - `INSTITUTION_REPRESENTATIVE` → `/institution` (`InstitutionEntryRedirect` inspects application status and directs to `/institution/onboarding`, `/institution/pending`, `/institution/rejected`, or `/institution/dashboard`).
  - `DONOR` / `COMMUNITY_REPRESENTATIVE` → `/donor` (with optional `/donor/onboarding`).
  - `RESTAURANT_REPRESENTATIVE` → `getRestaurantHomePath(user.restaurantApplicationStatus)`:
    - Missing status → `/restaurant/onboarding`
    - `'APPROVED'` → `/restaurant`
    - `'SUBMITTED' | 'PENDING_REVIEW' | 'UNDER_REVIEW' | 'CORRECTION_REQUIRED' | 'REJECTED'` → `/restaurant/status`
  - `ADMIN` → `/admin/verification`, `VERIFICATION_OFFICER` → `/officer/verification`.
- **Route Guards (`client/src/routes/ProtectedRoute.tsx` & `client/src/App.tsx`):** Protected routes isolate Donor (`DONOR`, `COMMUNITY_REPRESENTATIVE`), Institution (`INSTITUTION_REPRESENTATIVE`), Restaurant (`RESTAURANT_REPRESENTATIVE`), Admin, and Verification Officer trees. Note that `/restaurant/onboarding` is accessible for signup handoff and Google onboarding, while `/restaurant/*` verifies `restaurantApplicationStatus === 'APPROVED'` (except Vite dev-only `/restaurant/preview/*`).

---

## 3. Backend Architecture & API Route Mounting

Express app initialization (`server/src/app.ts`) configures JSON parsing, CORS against `env.FRONTEND_URL` (`server/src/config/env.ts` with fallback `.env` lookup), error handling (`notFoundHandler`, `errorHandler`), and mounts:

| Mount Path | Router Source | Role Scope / Notes |
|---|---|---|
| `/api/health` | `server/src/routes/health.routes.ts` | Public health check |
| `/api/auth` | `server/src/routes/auth.routes.ts` | Public login/register/Google OAuth + `POST /api/auth/register/restaurant` + authenticated `/me` |
| `/api/institutions` | `server/src/features/institution/i-institution.routes.ts` | `INSTITUTION_REPRESENTATIVE` (plus document download for Admin/Officer) |
| `/api/verification` | `server/src/features/institution/i-verification.routes.ts` | Verification tracking routes (preserved untouched) |
| `/api/restaurants` | `server/src/routes/restaurant.routes.ts` | `RESTAURANT_REPRESENTATIVE` onboarding/me/dashboard-access + Admin doc streaming |
| `/api/needs` | `server/src/features/donor/d-need.routes.ts` | Public/Donor read discovery over canonical `NeedModel` (`needs`) joined with active `APPROVED` `Institution`s |
| `/api/donations` | `server/src/features/donor/d-donation.routes.ts` | `DONOR`, `COMMUNITY_REPRESENTATIVE` (`donations` collection) |
| `/api/communities` | `server/src/features/donor/d-community.routes.ts` | Donor communities |
| `/api/donor` | `server/src/features/donor/d-donor.routes.ts` | `DONOR` workspace, onboarding, drives, occasions |

---

## 4. Database Connection, Authentication & Module Boundaries

- **MongoDB Connection (`server/src/config/database.ts`):** Uses `env.MONGODB_URI` (production Atlas DB `hridaya_db`; isolated test DB `hridaya_test`) with Windows DNS SRV fallback and reconnect logging.
- **Database-Backed Authentication (`server/src/middleware/auth.middleware.ts`):** `authenticate` verifies the JWT signature and fetches `User.findById(id).select('role isActive')` on every protected call, rejecting deleted or inactive accounts (`401`) and using the live database `role` rather than trusting stale JWT claims. `authorizeRoles(...)` enforces endpoint permissions (`403`).
- **Module Data Boundaries:**
  - **Institution ↔ Donor Boundary:** Both modules operate exclusively on canonical `needs` (`i-need.model.ts`) and shared `donations` (`server/src/models/donation.model.ts`). Legacy duplicate Donor collections (`donorneeds`, `donordonations`) were eliminated.
  - **Reservation vs Settlement Ownership:** Donors can pledge up to unallocated capacity (`quantityRequired - fulfilledQuantity - reservedQuantity`), transition accepted pledges to `PICKUP_ARRANGED`, and view confirmation. Only the owning approved Institution may `accept`, `reject`, record delivery, or `confirm-receipt` (`RECEIPT_CONFIRMED`). Donor attempts to call receipt confirmation (`PATCH /api/donations/:id/receipt`) fail with HTTP `403`.
  - **Restaurant Boundary:** Handles multipart registration, onboarding, document storage (`UPLOAD_DIR`), application status, and `APPROVED` dashboard gating (`requireApprovedRestaurant`). Surplus food offer creation (`FoodOffer`) and Institution ↔ Restaurant need matching are **not** connected yet (see `KNOWN_LIMITATIONS.md`).

---

## 5. System Architecture Diagram

```mermaid
flowchart LR
  subgraph Client["React + TypeScript SPA (client/src)"]
    AuthUI["AuthCard / AuthContext / roleRedirect"]
    DonorUI["Donor Dashboard (features/donor/d-*)"]
    InstUI["Institution Dashboard (features/institution/i-*)"]
    RestUI["Restaurant Portal (features/restaurant/r-*)"]
  end

  subgraph Server["Express API (server/src/app.ts)"]
    AuthMW["authenticate + authorizeRoles"]
    AuthAPI["/api/auth/*"]
    InstAPI["/api/institutions/* (needs, contributions)"]
    DonorAPI["/api/needs, /api/donations, /api/communities, /api/donor"]
    RestAPI["/api/restaurants/* (onboarding, me, dashboard-access)"]
  end

  subgraph MongoDB["MongoDB (hridaya_db / hridaya_test)"]
    Users[(users)]
    Insts[(institutions)]
    Needs[(needs)]
    Donations[(donations)]
    Rests[(restaurants)]
    DonorDocs[(donorprofiles, donorcommunities, communitydrives, specialoccasionrequests)]
  end

  AuthUI --> AuthAPI
  DonorUI --> DonorAPI
  InstUI --> InstAPI
  RestUI --> RestAPI

  AuthAPI --> Users
  AuthAPI --> Rests
  DonorAPI --> AuthMW
  InstAPI --> AuthMW
  RestAPI --> AuthMW

  InstAPI --> Needs
  InstAPI --> Donations
  DonorAPI --> Needs
  DonorAPI --> Donations
  DonorAPI --> DonorDocs
  InstAPI --> Insts
  RestAPI --> Rests
```
