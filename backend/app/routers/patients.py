from datetime import date
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from ..ai_service import analyze_medical_report
from ..database import get_db
from .. import models
from ..security import require_roles
from .prescriptions import parse_medications

router = APIRouter(prefix="/patients", tags=["Patients"])


@router.get("")
def list_patients(
    email: str = Query(default=""),
    user: models.User = Depends(require_roles("doctor", "lab", "admin")),
    db: Session = Depends(get_db),
):
    query = db.query(models.Patient, models.User).join(models.User, models.Patient.user_id == models.User.id)
    if user.role == "doctor":
        doc = db.query(models.Doctor).filter(models.Doctor.user_id == user.id).first()
        if not doc:
            return []
        appt_pids = [r[0] for r in db.query(models.Appointment.patient_id).filter(models.Appointment.doctor_id == doc.id).all()]
        consent_pids = [r[0] for r in db.query(models.ConsentLog.patient_id).filter(models.ConsentLog.granted_to_user_id == user.id, models.ConsentLog.granted.is_(True)).all()]
        allowed = set(appt_pids + consent_pids)
        if not allowed:
            return []
        query = query.filter(models.Patient.id.in_(allowed))
    elif user.role == "lab":
        if email.strip():
            query = query.filter(models.User.email == email.strip().lower())
        else:
            lab = db.query(models.Laboratory).filter(models.Laboratory.user_id == user.id).first()
            if not lab:
                return []
            rpt_pids = {r[0] for r in db.query(models.LabReport.patient_id).filter(models.LabReport.lab_id == lab.id).all()}
            if not rpt_pids:
                return []
            query = query.filter(models.Patient.id.in_(rpt_pids))
    rows = query.all()
    return [
        {
            "id": p.id,
            "user_id": u.id,
            "full_name": u.full_name,
            "email": u.email,
            "blood_group": p.blood_group,
        }
        for p, u in rows
    ]


@router.get("/timeline")
def get_health_timeline(
    user: models.User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
):
    patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
    if not patient:
        return []

    events = []
    for appt in db.query(models.Appointment).filter(models.Appointment.patient_id == patient.id).all():
        doc = db.query(models.Doctor).filter(models.Doctor.id == appt.doctor_id).first()
        doc_user = db.query(models.User).filter(models.User.id == doc.user_id).first() if doc else None
        events.append(
            {
                "type": "appointment",
                "date": appt.appointment_date,
                "title": f"Appointment with {doc_user.full_name if doc_user else 'Doctor'}",
                "subtitle": f"{appt.time_slot} • Status: {appt.status}",
                "details": appt.reason or "Consultation",
            }
        )
    for rx in db.query(models.Prescription).filter(models.Prescription.patient_id == patient.id).all():
        _, meds_summary = parse_medications(rx.medications)
        events.append(
            {
                "type": "prescription",
                "date": rx.created_at.strftime("%Y-%m-%d"),
                "title": "Digital Prescription Issued",
                "subtitle": f"Follow-up: {rx.follow_up_date or 'Not set'}",
                "details": meds_summary,
            }
        )
    for rpt in db.query(models.LabReport).filter(models.LabReport.patient_id == patient.id).all():
        events.append(
            {
                "type": "lab_report",
                "date": rpt.created_at.strftime("%Y-%m-%d"),
                "title": f"Lab Report: {rpt.test_name}",
                "subtitle": f"Status: {rpt.status}",
                "details": rpt.ai_summary or "Open AI Explainer to view summary.",
            }
        )
    for fu in db.query(models.Followup).filter(models.Followup.patient_id == patient.id).all():
        events.append(
            {
                "type": "followup",
                "date": fu.due_date,
                "title": "Scheduled Follow-Up Reminder",
                "subtitle": f"Status: {fu.status}",
                "details": fu.notes,
            }
        )

    events.sort(key=lambda x: x["date"], reverse=True)
    return events


@router.get("/reminders")
def get_reminders(
    user: models.User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
):
    patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
    if not patient:
        return []

    today = date.today()
    items = []

    def _classify(due_str: str) -> tuple[int, str]:
        try:
            due = date.fromisoformat(due_str.strip())
            diff = (due - today).days
        except ValueError:
            diff = 9999
        if diff < 0:
            return diff, "overdue"
        if diff == 0:
            return diff, "today"
        return diff, "upcoming"

    appts = (
        db.query(models.Appointment)
        .filter(models.Appointment.patient_id == patient.id, models.Appointment.status == "scheduled")
        .all()
    )
    for appt in appts:
        doc = db.query(models.Doctor).filter(models.Doctor.id == appt.doctor_id).first()
        doc_user = db.query(models.User).filter(models.User.id == doc.user_id).first() if doc else None
        days_rem, status = _classify(appt.appointment_date)
        items.append(
            {
                "id": f"appt-{appt.id}",
                "type": "appointment",
                "title": f"Appointment ({appt.time_slot})",
                "doctor_name": doc_user.full_name if doc_user else "Doctor",
                "clinic": doc.clinic_location if doc else "",
                "due_date": appt.appointment_date,
                "days_remaining": days_rem,
                "status": status,
            }
        )

    rxs = (
        db.query(models.Prescription)
        .filter(models.Prescription.patient_id == patient.id)
        .all()
    )
    for rx in rxs:
        due_str = (rx.follow_up_date or "").strip()
        if not due_str:
            continue
        doc = db.query(models.Doctor).filter(models.Doctor.id == rx.doctor_id).first()
        doc_user = db.query(models.User).filter(models.User.id == doc.user_id).first() if doc else None
        days_rem, status = _classify(due_str)
        items.append(
            {
                "id": f"rx-{rx.id}",
                "type": "follow_up",
                "title": f"Prescription Follow-up (Rx #{rx.id})",
                "doctor_name": doc_user.full_name if doc_user else "Doctor",
                "clinic": doc.clinic_location if doc else "",
                "due_date": due_str,
                "days_remaining": days_rem,
                "status": status,
            }
        )

    items.sort(key=lambda x: (x["days_remaining"], x["due_date"]))
    return items


@router.get("/biomarker-trends")
def get_biomarker_trends(
    user: models.User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
):
    patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
    if not patient:
        return []

    reports = (
        db.query(models.LabReport)
        .filter(models.LabReport.patient_id == patient.id)
        .order_by(models.LabReport.created_at.asc(), models.LabReport.id.asc())
        .all()
    )

    grouped: dict[str, dict] = {}
    for rpt in reports:
        analysis = analyze_medical_report(rpt.extracted_text or "")
        date_str = rpt.created_at.strftime("%Y-%m-%d") if rpt.created_at else ""
        for b in analysis.get("biomarkers", []):
            name = b["name"]
            if name not in grouped:
                grouped[name] = {
                    "name": name,
                    "unit": b["unit"],
                    "ref_min": b["ref_min"],
                    "ref_max": b["ref_max"],
                    "points": [],
                }
            grouped[name]["points"].append(
                {
                    "report_id": rpt.id,
                    "test_name": rpt.test_name,
                    "date": date_str,
                    "value": b["value"],
                    "status": b["status"],
                }
            )

    return list(grouped.values())
