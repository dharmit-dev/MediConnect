# MediConnect — Intelligent Healthcare Coordination & Management System

**Project ID:** `PRJ_CE_6_2027_40`  
**Major:** Full Stack Web & Mobile App Development (CHARUSAT / DEPSTAR — 6th Semester)  
**Internal Guide:** Mr. Hiteshkumar Makwana (`hiteshmakwana.dit@charusat.ac.in`)

**Team Members:**
1. **Monani Dharmit Rajeshbhai** (`D25DCE159` · CE) — Team Leader / Backend Architect
2. **Jasani Rutvik Kamleshkumar** (`24DCE048` · CE)
3. **Raulji Siddharthsinh Mayursinh** (`D25DCE156` · CE)
4. **Patel Japesh Kaushikbhai** (`D25DCE157` · CE)
5. **Pansara Het Ashokbhai** (`D25DCE161` · CE)

> **Vision:** *"One patient. One connected healthcare journey."*  
> Unifies **Patients**, **Doctors**, **Diagnostic Labs**, and **Admins** in a single role-based, consent-aware platform featuring a **Unified Patient Health Timeline** and an **AI Medical Report Explainer** (educational summaries only—never diagnoses or prescribes).

---

## Project Structure

```text
mediconnect/
├── backend/        # FastAPI + SQLAlchemy + JWT RBAC + AI Report Explainer
├── web/            # Next.js 14 (App Router) + TypeScript + Tailwind CSS
├── mobile/         # Expo React Native Patient Mobile App
├── database/       # PostgreSQL init.sql (13 tables) & seed.sql (synthetic data)
├── docs/           # Architecture, API Reference, and Team Roles
└── docker-compose.yml
```

---

## Quick Start (Local Development)

### 1. Start the Backend (FastAPI)
The backend automatically falls back to local **SQLite** (`mediconnect.db`) if `DATABASE_URL` is not set, and auto-seeds demo accounts on first startup—so you can run it immediately without Docker or PostgreSQL!

```bash
cd backend
python -m venv venv
# Windows: venv\Scripts\activate  |  Linux/macOS: source venv/bin/activate
pip install -r requirements.txt
# Optional: copy .env.example to .env
uvicorn app.main:app --reload --port 8000
```
* **Swagger UI Docs:** http://localhost:8000/docs
* **Health Check:** http://localhost:8000/health

### 2. Start the Web App (Next.js)
```bash
cd web
npm install
# Optional: copy .env.local.example to .env.local
npm run dev
```
* **Web Portal:** http://localhost:3000

### 3. Start the Mobile App (Expo React Native)
```bash
cd mobile
npm install
npx expo start
```
*(Set `EXPO_PUBLIC_API_URL` or update `API_BASE_URL` in `mobile/src/api.ts` to your PC's local IP when testing on a physical phone via Expo Go.)*

### 4. Optional: Docker Compose (PostgreSQL + Backend + Web)
```bash
docker-compose up --build
```

---

## Demo Accounts (Pre-Seeded Synthetic Data)

| Role | Email | Password |
| :--- | :--- | :--- |
| **Patient** | `rahul@mediconnect.demo` | `Demo@123` |
| **Doctor** | `mehta@mediconnect.demo` | `Demo@123` |
| **Lab Admin** | `priya@mediconnect.demo` | `Demo@123` |
| **System Admin** | `admin@mediconnect.demo` | `Demo@123` |

*(All data is synthetic for academic demonstration. Do not upload real personal medical records.)*

---

## Key Features Included
* **Auth, Role Guards & RBAC:** JWT authentication, bcrypt hashing, reusable frontend `useAuthGuard` with `/login` redirects and `401` auto-clear across `/patient`, `/doctor`, `/lab`, and `/admin`.
* **OWASP BOLA Protection:** Role-scoped endpoints ensure patients, doctors, and labs only access authorized records, prescriptions, orders, and lab reports.
* **Consent Management & Admin Audit Log:** Patients grant/revoke access for verified doctors and labs via `/consents` (enforced on report listing & AI explainers); `/admin` displays a filterable audit trail (`CONSENT_*`, `REPORT_*`, `PRESCRIPTION_*`, `EMERGENCY_CARD_*`, `LAB_ORDER_*`) with refresh.
* **Structured Digital Prescriptions & PDF Export:** Doctors build structured medicine rows (`name`, `dosage`, `frequency`, `duration`, `timing`) with advice & follow-up dates; patients and doctors can download formatted prescription PDFs (`fpdf2`) with `PRESCRIPTION_EXPORTED` logging.
* **Lab Report Biomarker Range Gauges & Trends:** Parses 12 common panel markers from uploaded `.pdf`/`.txt` reports or pasted text (`POST /ai/explain-report` & `/ai/explain-text`), renders horizontal Low/Normal/High gauges, and plots longitudinal inline SVG trend charts (`GET /patients/biomarker-trends`).
* **Emergency QR Health Card:** Patients configure vital details (blood group, allergies, emergency contact, critical notes) with a locally generated scannable QR code (`qrcode.react`), copy/preview, regenerate, and revoke controls; public `/emergency/[token]` exposes only privacy-safe fields and active medications with no login required.
* **Follow-up Reminders & Doctor Search:** Patient `/patients/reminders` surfaces overdue/today/upcoming appointments and prescription follow-ups; `GET /doctors` supports search (`?q=`) and specialty filtering (`?specialization=`).
* **Closed-Loop Doctor–Lab Test Orders:** Doctors order tests (`POST /lab-orders`), labs collect samples and pre-fill report uploads (`PATCH /lab-orders/{id}/status` + optional `order_id` on upload) to auto-complete orders, and patients track status.
* **Admin Analytics:** `/admin` shows 7-day platform activity bars, Lab Order Status breakdown, and Top 5 audit actions via `GET /admin/analytics`.
