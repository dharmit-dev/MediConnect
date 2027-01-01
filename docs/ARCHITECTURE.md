# MediConnect System Architecture

```text
                    MEDICONNECT
                         |
         +---------------+---------------+
         |                               |
  Next.js Web App               Expo Mobile App
 (Patient/Doctor/Lab/Admin)      (Patient App)
         |                               |
         +---------------+---------------+
                         | (HTTPS + JWT Bearer)
                  FastAPI Backend
                         |
              Auth / RBAC / Audit Layer
                         |
     +-------------------+-------------------+
     |         |         |         |         |
  Patients  Doctors  Appointments Labs    AI Service
     |         |         |         |         |
     +-------------------+-------------------+
                         |
           PostgreSQL (Supabase / Docker)
                         |
         +---------------+---------------+
         |                               |
  Private File Storage             OCR + LLM Pipeline
  (Signed URLs / Local)         (Report Explainer Engine)
```

## Security & Privacy Highlights
1. **Authentication:** bcrypt password hashing + signed JWT tokens (`HS256`).
2. **Authorization (RBAC + BOLA):** Every endpoint verifies both the caller's role and resource ownership (`patient_id == current_patient.id`).
3. **Audit Logging:** Every prescription creation, report upload, report view, and AI analysis writes an entry to `audit_logs`.
4. **AI Safety Guardrails:** The AI assistant never diagnoses diseases or prescribes medications; it outputs plain-language explanations, flags values outside reference ranges, and suggests questions to ask a doctor.
5. **DPDP Act 2023 / Rules 2025 Alignment:** Uses explicit consent logs (`consent_logs`), data minimization, and synthetic patient records for the prototype.
