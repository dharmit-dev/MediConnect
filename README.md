# MediConnect

**An Intelligent Healthcare Coordination and Management System**

MediConnect is a full-stack, role-based healthcare coordination platform built as a 6th-semester B.Tech capstone project (`PRJ_CE_6_2027_40`) at **Devang Patel Institute of Advance Technology and Research (DEPSTAR), CHARUSAT**. It connects patients, doctors, diagnostic labs, and administrators in one audited workflow—from doctor discovery and structured digital prescriptions to closed-loop lab orders, biomarker trend analytics, and a revocable emergency QR health card.

---

## Key Features

### Role-Based Access & Security
- **Dedicated Role Portals:** Separate, guarded dashboards for Patients (`/patient`), Doctors (`/doctor`), Labs (`/lab`), and Admins (`/admin`).
- **Auth & BOLA Protection:** Role guards, `401` redirect handling, and Broken Object Level Authorization (BOLA) checks on lab reports and AI endpoints.
- **Interactive Consent Management:** Patients can grant or revoke doctor access to their records, with every sensitive action logged in real time.

### Clinical & Lab Workflows
- **Doctor Search & Follow-up Reminders:** Specialty dropdown filter for discovering doctors, appointment booking, and follow-up reminders with urgency badges.
- **Structured Digital Prescriptions & PDF Export:** Dynamic prescription builder for doctors with instant downloadable Rx PDFs generated via `fpdf2`.
- **Closed-Loop Doctor–Lab Test Orders:** End-to-end status tracking (`ordered` → `sample_collected` → `completed`) where lab report uploads automatically complete linked orders.
- **Biomarker Range Gauges & Trend Graphs:** 12-marker parser (Hemoglobin, HbA1c, Fasting Glucose, Vitamin D, Cholesterol, LDL, HDL, Triglycerides, TSH, Creatinine, WBC, Platelets) with visual normal-range bands and inline SVG longitudinal trend charts (`LOW` / `NORMAL` / `HIGH` indicators).

### Emergency & Admin Capabilities
- **Emergency QR Health Card:** Revocable, read-only public emergency profile (`/emergency/[token]`) with locally generated SVG QR codes.
- **Admin & Audit Dashboard:** KPI overview, user verification list, filterable Audit Log, and **Activity & Order Analytics** (7-day platform activity bar chart, lab order status breakdown, and top 5 audit actions).

---

## Tech Stack

- **Backend:** FastAPI (Python), `fpdf2` (PDF generation)
- **Web Frontend:** Next.js (TypeScript, Light Mode UI, responsive down to 400px, zero-dependency inline SVG/CSS charts)
- **Mobile App:** Expo / React Native (`mobile/`)
- **Database:** PostgreSQL / SQLite
- **Containerization:** Docker Compose

---

## Repository Structure

```text
MediConnect/
├── backend/            # FastAPI server, routers, AI biomarker parser, PDF generator
├── database/           # SQL schema and seed data
├── docs/               # Project documentation
├── mobile/             # Expo React Native patient app
├── web/                # Next.js web application (Patient, Doctor, Lab, Admin, Emergency)
├── docker-compose.yml  # Multi-service local setup
├── .gitignore
└── README.md
```

---

## Team & Supervision

**Project ID:** `PRJ_CE_6_2027_40`  
**Institution:** Devang Patel Institute of Advance Technology and Research (DEPSTAR), CHARUSAT  
**Faculty Guide:** Mr. Hiteshkumar Makwana  

Developed by a 5-member B.Tech (6th Semester) team as a full-stack capstone project.
