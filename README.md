# ♡ HRIDAYA – A Little From You

### Connecting Humanity Through Meaningful Acts of Giving

---

## 1. Project Introduction

**HRIDAYA** is a unified, needs-driven donation and resource coordination platform designed to bridge the gap between people willing to help and institutions that genuinely need support.

Orphanages, old-age homes, and other care institutions often require essential resources such as groceries, clothing, stationery, medicines, and daily necessities. At the same time, restaurants and hotels may have suitable surplus food, apartment communities organize collection drives, and individual donors want to contribute—yet all lack a reliable, transparent way to coordinate around verified needs.

HRIDAYA brings donors, communities, hospitality partners, care institutions, and platform administrators together on a single platform to make giving accessible, organized, transparent, and trackable.

---

## 2. Project Purpose

HRIDAYA aims to solve three core coordination challenges in community giving:

1. **Trust & Authenticity:** Ensure institutions are physically verified before publishing public resource requirements.
2. **Needs-Driven Fulfilment:** Replace ad-hoc, mismatched donations with structured institutional needs and multi-donor quantity tracking.
3. **Timely Surplus Redistribution:** Connect restaurants and hotels having safe, eligible surplus food with nearby verified institutions through an explainable, rule-based matching system.

---

## 3. Main User Roles

- **Individual Donors:** Browse verified institutional needs, pledge or deliver essential items, participate in community drives, and sponsor celebrations (*Celebrate with Purpose*).
- **Apartment / Community Groups:** Coordinate group contributions and community clothing or resource drives.
- **Restaurants & Hotels:** Publish time-sensitive surplus-food offers with hygiene, preparation, and collection-window details.
- **Verified Orphanages:** Undergo verification, publish essential and celebration needs, review matched food offers, and confirm donation receipts.
- **Verified Old-Age Homes:** Undergo verification, publish essential and celebration needs, review matched food offers, and confirm donation receipts.
- **Platform Administrators & Field Verification Officers:** Review institution applications, assign field officers, conduct physical inspections, approve/reject institutions, and maintain audit oversight.

---

## 4. Core Features & Workflows

1. **Physical Institution Verification:** Document submission, admin review, field officer assignment, visit coordination, physical inspection (with rescheduling/reinspection support), PDF inspection reports, and admin approval/rejection.
2. **Institutional Needs Management:** Approved institutions create single-item or multi-item resource needs (with optional targeted restaurant food requests) for public discovery.
3. **Multi-Donor Contribution Fulfilment:** Multiple donors contribute toward a single need while atomic backend logic tracks `reservedQuantity`, `fulfilledQuantity`, and remaining capacity without over-allocation.
4. **Restaurant Surplus-Food Offers & Safety Eligibility:** Hospitality partners list surplus food with preparation time, storage temperature/type, hygienic packaging, and collection-window metadata evaluated against 7 deterministic safety rules.
5. **Explainable Rule-Based Smart Matching:** Pre-filters ineligible offers and ranks eligible food offers against verified food needs using transparent weighted scoring (`0.30*D + 0.25*U + 0.20*Q + 0.25*T`).
6. **Mutual Pickup Coordination, Email OTP Handover & Digital PDF Receipts:** Supports both *I Will Deliver Myself* and *Institution Will Pick Up* workflows with mutual schedule negotiation, mandatory travel confirmation checkboxes, post-handover cancellation locks, single-use 6-digit email OTP verification, welfare acknowledgements, and private GridFS-backed PDF receipts (`pdfkit`).
7. **ImpactTrack & Share Impact:** Institutions share distribution photo updates and thank-you notes with donors, submit auditable stock utilisation reports, and coordinate independent verification partners and donor concerns.
8. **Community Drives & Celebrate with Purpose:** Apartment/community groups manage memberships, collection drives, and community-attributed donations, while individual donors can sponsor special-occasion celebrations.
9. **Multilingual AI Companion:** Supports English, Hindi, and Telugu navigation and guided form filling via local Ollama (`qwen3:4b`) with Groq fallback and optional Mithi Tiny (`charvi` voice) TTS.
10. **Cohesive HRIDAYA Feedback Design System:** Unified warm cream, peach, terracotta, and chocolate-brown semantic tokens (`Alert`, `InlineMessage`, `Toast`, `StatusBadge`, `ConfirmDialog`) across all portals.

For detailed workflow and architecture documentation, see [HRIDAYA_COMPLETE_WORKFLOW_ANALYSIS.md](HRIDAYA_COMPLETE_WORKFLOW_ANALYSIS.md) and [WORKFLOWS.md](shared-docs/WORKFLOWS.md).

---

## 5. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React, TypeScript, Vite, Tailwind CSS, React Router, Axios, Lucide React, `vite-plugin-pwa` |
| **Backend** | Node.js, Express, TypeScript, Zod, Nodemailer, PDFKit |
| **Database & Storage** | MongoDB Atlas, Mongoose, MongoDB GridFS (`private_documents`) |
| **Auth & Security** | JSON Web Tokens (JWT), `bcryptjs`, Google Identity Services (`google-auth-library`), Email OTP Verification, Role-Based Access Control (RBAC) |
| **AI & Voice (Optional)** | Local Ollama (`qwen3:4b`), Groq API fallback, Mithi Tiny FastAPI TTS (`charvi` voice) |

---

## 6. Repository Structure

```text
HRIDAYA/
├── client/                                 # Main Web App + PWA (Port 5173): Donor, Community, Restaurant, Institution, Verification Partner
├── admin-portal/                           # Admin Portal (Port 5174): Institutions, Restaurants, Officers, Users, Operations, Analytics, ImpactTrack
├── field-officer-portal/                   # Field Verification Officer Portal (Port 5175): Assignments, Visits, Checklists, Evidence, History
├── server/                                 # Express + TypeScript REST API (Port 5000), Mongoose Models, GridFS Storage & Tests
├── shared-docs/                            # Architecture, API contracts, workflows, matching specs & QA docs
├── HRIDAYA_COMPLETE_WORKFLOW_ANALYSIS.md   # Full-stack workflow, database, API & status lifecycle report
├── README.md                               # Project overview & setup guide
└── .gitignore                              # Repository ignore rules
```

---

## 7. Team Responsibilities

| Developer | Role | Owned Directory | Primary Responsibilities |
| :--- | :--- | :--- | :--- |
| **Developer 1** | Frontend Lead | `client/` | React + TypeScript UI, routing, Axios API integration, PWA setup |
| **Developer 2** | Backend Lead | `server/` | Node.js + Express + TypeScript API, MongoDB Atlas connection, Mongoose models, auth & business logic |
| **Developer 3** | Architecture, Core Logic & Integration Lead | `shared-docs/`, root docs | System architecture, API contracts, database design, workflow & matching specs, integration coordination, test documentation |

---

## 8. Development Methodology

- **Timeline:** 15 days.
- **Branching Strategy:**
  - `main`: Stable production-ready branch.
  - `develop`: Daily integration branch (all feature PRs target `develop`).
  - `feature/frontend`: Reserved for Developer 1.
  - `feature/backend`: Reserved for Developer 2.
  - Documentation / integration branch: Used by Developer 3 for `shared-docs/` updates.
- **Daily Cadence:** Parallel daily development on dedicated branches followed by mandatory end-of-day integration into `develop` and full-stack verification.

See [DEVELOPMENT_GUIDELINES.md](shared-docs/DEVELOPMENT_GUIDELINES.md) for the full workflow and daily PR checklist.

---

## 9. Local Setup Instructions

### Prerequisites

- **Node.js** (LTS recommended, v18+) and **npm**
- **Git**
- **MongoDB Atlas** connection URI (for backend setup)

### Step 1: Clone the Repository

```bash
git clone https://github.com/Nikhil-220851/Hridaya.git
cd Hridaya
```

Switch to the integration branch (`develop`) or your assigned feature branch once initialized:

```bash
git checkout develop
```

### Step 2: Backend Setup (`server/`)

1. Navigate to `server/` and install dependencies:
   ```bash
   cd server
   npm install
   ```
2. Copy `.env.example` to `.env` and configure required variables (`PORT=5000`, `MONGODB_URI`, `JWT_SECRET`, SMTP/Email, Google OAuth, and optional Ollama/Groq/Mithi TTS settings).
3. Start the backend server on `http://localhost:5000`:
   ```bash
   npm run dev
   ```
4. Verify the health endpoint:
   `GET http://localhost:5000/api/health`
5. Optional backend scripts:
   ```bash
   npm test                  # Run backend test suites
   npx tsc --noEmit          # Type-check backend
   npm run create-admin -- --email <email> --password <pass> --name "<Name>"
   ```

### Step 3: Frontend Portals Setup

1. **Main Client (`client/` — `http://localhost:5173`):**
   ```bash
   cd client
   npm install
   npm run dev
   ```
2. **Admin Portal (`admin-portal/` — `http://localhost:5174`):**
   ```bash
   cd admin-portal
   npm install
   npm run dev
   ```
3. **Field Officer Portal (`field-officer-portal/` — `http://localhost:5175`):**
   ```bash
   cd field-officer-portal
   npm install
   npm run dev
   ```

To build any frontend portal for production, run `npm run build` (`tsc -b && vite build`) inside its directory.

### Shared Architecture & Contracts

Before implementing or modifying endpoints, schemas, or matching logic, consult:

- [API_CONTRACTS.md](shared-docs/API_CONTRACTS.md)
- [DATABASE_DESIGN.md](shared-docs/DATABASE_DESIGN.md)
- [WORKFLOWS.md](shared-docs/WORKFLOWS.md)
- [MATCHING_LOGIC.md](shared-docs/MATCHING_LOGIC.md)
- [TEST_CASES.md](shared-docs/TEST_CASES.md)

---

## 10. Security Guidelines

- **No Secrets in Git:** Never commit `.env`, `.env.*` (except `.env.example`), API keys, JWT secrets, or MongoDB credentials.
- **Private Institution Documents:** Verification documents uploaded by institutions must remain private in secure storage and never be exposed on public API endpoints or committed to the repository.
- **Password & Token Hygiene:** Passwords must be hashed with `bcryptjs`; sessions must use signed JWTs with appropriate expiration.
- **Input Validation & RBAC:** Validate all incoming API payloads with Zod and enforce Role-Based Access Control on protected routes.
- **Auditability:** Important status changes (verification decisions, need publication, donation fulfilment, and receipt confirmation) must be traceable.

---

### 🎯 Our Vision

To build a connected and trustworthy ecosystem where every genuine need can find a helping hand, every contribution has a purpose, and even a little from one person can make a meaningful difference.

**HRIDAYA – A Little From You. A Lot of Hope for Someone.**
