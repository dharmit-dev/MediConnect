# MediConnect API Reference (FastAPI)

Base URL: `http://localhost:8000` (Interactive Swagger docs at `/docs`).

| Method | Endpoint | Roles | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Public | Register a new patient, doctor, or lab account |
| `POST` | `/auth/login` | Public | Authenticate and receive JWT token |
| `GET` | `/auth/me` | Any | Get current authenticated user profile |
| `GET` | `/doctors` | Any | Search doctors by specialization or name |
| `POST` | `/appointments` | Patient | Book a conflict-free appointment |
| `GET` | `/appointments` | Patient/Doctor/Admin | List role-scoped appointments |
| `PATCH` | `/appointments/{id}/status` | Patient/Doctor | Confirm, complete, or cancel appointment |
| `POST` | `/prescriptions` | Doctor | Issue a digital prescription linked to an appointment |
| `GET` | `/prescriptions` | Patient/Doctor | List authorized prescriptions |
| `POST` | `/lab-reports/upload` | Lab/Patient | Upload a PDF/TXT diagnostic report |
| `GET` | `/lab-reports` | Patient/Doctor/Lab | List authorized diagnostic reports |
| `POST` | `/ai/explain-report` | Patient/Doctor | Extract text, flag out-of-range values, and summarize a report |
| `GET` | `/patients/timeline` | Patient | Unified chronological health timeline |
| `GET` | `/notifications` | Any | Fetch user notifications |
| `PATCH` | `/notifications/{id}/read` | Any | Mark a notification as read |
| `GET` | `/admin/overview` | Admin | Platform metrics & verification counts |
| `GET` | `/admin/audit-logs` | Admin | Security audit log entries |
| `PATCH` | `/admin/verify/{user_id}` | Admin | Verify a doctor or lab account |
