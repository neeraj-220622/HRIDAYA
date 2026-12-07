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

1. **Physical Institution Verification:** Document submission, admin review, field officer assignment, visit coordination, physical inspection (with rescheduling/reinspection support), and approval/rejection.
2. **Institutional Needs Management:** Approved institutions create and publish structured resource needs for public discovery.
3. **Multi-Donor Contribution Fulfilment:** Multiple donors contribute toward a single need while backend logic tracks fulfilled and remaining quantities until fulfilled.
4. **Restaurant Surplus-Food Offers:** Hospitality partners list surplus food along with preparation time, safety, quantity, and pickup-window metadata.
5. **Explainable Rule-Based Smart Matching:** Pre-filters ineligible offers and ranks eligible food offers against verified institutional needs using transparent weighted scoring.
6. **Pickup, Delivery & Receipt Tracking:** End-to-end donation lifecycle tracking from submission and acceptance to pickup, delivery, and receipt confirmation.
7. **Community Clothing Drives:** Coordinated collection initiatives led by apartment and community groups.
8. **Celebrate with Purpose:** Meaningful birthday and special-occasion giving through verified institutional needs and approved celebrations.

For detailed workflow diagrams and rules, see [WORKFLOWS.md](shared-docs/WORKFLOWS.md).

---

## 5. Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React, TypeScript, Vite, Tailwind CSS, React Router, Axios, Lucide React, `vite-plugin-pwa` |
| **Backend** | Node.js, Express, TypeScript, Zod |
| **Database** | MongoDB Atlas, Mongoose |
| **Auth & Security** | JSON Web Tokens (JWT), `bcryptjs`, Role-Based Access Control (RBAC) |

---

## 6. Repository Structure

```text
Hridaya/
├── client/                 # Frontend application (Developer 1)
├── server/                 # Backend API & database layer (Developer 2)
├── shared-docs/            # Architecture, contracts, workflows, tests & guidelines (Developer 3)
│   ├── API_CONTRACTS.md
│   ├── DATABASE_DESIGN.md
│   ├── WORKFLOWS.md
│   ├── MATCHING_LOGIC.md
│   ├── TEST_CASES.md
│   └── DEVELOPMENT_GUIDELINES.md
├── README.md               # Project overview & setup guide
└── .gitignore              # Repository ignore rules
```

> **Day 1 Status Note:** On Day 1, `shared-docs/`, `README.md`, and `.gitignore` establish the architecture and integration baseline. `client/` and `server/` are owned and initialized independently by Developer 1 and Developer 2 respectively.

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

### Step 2: Backend Setup (`server/` — Developer 2)

Once `server/` is initialized in your branch:

1. Navigate to `server/` and install dependencies:
   ```bash
   cd server
   npm install
   ```
2. Copy `.env.example` to `.env` and configure required variables (such as `PORT=5000` and `MONGODB_URI`):
   ```bash
   cp .env.example .env
   ```
3. Start the backend server on `http://localhost:5000`:
   ```bash
   npm run dev
   ```
4. Verify the Day 1 health endpoint:
   `GET http://localhost:5000/api/health`

### Step 3: Frontend Setup (`client/` — Developer 1)

Once `client/` is initialized in your branch:

1. Navigate to `client/` and install dependencies:
   ```bash
   cd client
   npm install
   ```
2. Copy `.env.example` to `.env` and configure the API base URL (`http://localhost:5000/api`) if applicable.
3. Start the Vite development server on `http://localhost:5173`:
   ```bash
   npm run dev
   ```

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
