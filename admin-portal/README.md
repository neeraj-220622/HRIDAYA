# HRIDAYA — Standalone Admin Operations Portal (`admin-portal/`)

Independent internal administration frontend for HRIDAYA, built with **React + TypeScript + Vite + Tailwind CSS + React Router + Axios + Lucide React**. Connected directly to the HRIDAYA Express backend and existing MongoDB database (`hridaya_db`).

## Quick Start

1. Start the Express backend (`server/`):

```bash
cd server
npm install
npm run create-admin -- --email admin@hridaya.org --password <StrongPassword> --name "Platform Admin"
npm run dev
```

2. Start the Admin Portal (`admin-portal/`):

```bash
cd admin-portal
cp .env.example .env
npm install
npm run dev
```

Runs independently on **`http://localhost:5174`**.

### Environment Variables

- `VITE_API_URL`: Express API base URL (`/api` via Vite dev proxy in `vite.config.ts`, or `http://localhost:5000/api`).

---

## Live Backend APIs Consumed (`server/src/features/admin/`)

All `/api/admin/*` endpoints strictly enforce `authenticate` + `authorizeRoles('ADMIN')` on the backend:

- `GET /api/health`, `POST /api/auth/login`, `GET /api/auth/me`
- `GET /api/admin/overview` — Live MongoDB counts & recent platform activity
- `GET /api/admin/institutions`, `GET /api/admin/institutions/:id/documents/:docId`, `GET /api/admin/institutions/:id/inspection-report`, `POST /api/admin/institutions/:id/assign-officer`, `PATCH /api/admin/institutions/:id/decision`
- `GET /api/admin/restaurants`, `GET /api/admin/restaurants/:id/documents/:docId`, `PATCH /api/admin/restaurants/:id/decision`
- `GET /api/admin/field-officers`, `POST /api/admin/field-officers`, `GET /api/admin/inspections`, `PATCH /api/admin/inspections/:id/reassign`
- `GET /api/admin/users`, `PATCH /api/admin/users/:id/status`
- `GET /api/admin/needs`, `GET /api/admin/donations`, `GET /api/admin/food-offers`, `GET /api/admin/complaints`
- `GET /api/admin/reports` — Live verification distribution, 6-week donation trend, and Field Officer performance aggregations
