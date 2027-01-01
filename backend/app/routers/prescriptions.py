import json
from fastapi import APIRouter, Depends, HTTPException, Response, status
from fpdf import FPDF
from sqlalchemy.orm import Session
from ..database import get_db
from .. import models, schemas
from ..security import get_current_user, log_audit, require_roles

router = APIRouter(prefix="/prescriptions", tags=["Prescriptions"])


def _safe_pdf_text(value: str | None) -> str:
    text = (value or "").replace("—", "-").replace("–", "-").replace("•", "*").replace("₹", "Rs. ")
    return text.encode("latin-1", "replace").decode("latin-1")


def parse_medications(raw: str | None) -> tuple[list[dict], str]:
    raw_text = (raw or "").strip()
    if not raw_text:
        return [], ""
    try:
        parsed = json.loads(raw_text)
        if isinstance(parsed, list):
            items: list[dict] = []
            parts: list[str] = []
            for m in parsed:
                if not isinstance(m, dict):
                    continue
                item = {
                    "name": str(m.get("name", "")).strip(),
                    "dosage": str(m.get("dosage", "")).strip(),
                    "frequency": str(m.get("frequency", "")).strip(),
                    "duration": str(m.get("duration", "")).strip(),
                    "timing": str(m.get("timing", "After Food")).strip() or "After Food",
                }
                if item["name"]:
                    items.append(item)
                    meta = ", ".join(x for x in [item["dosage"], item["frequency"], item["duration"], item["timing"]] if x)
                    parts.append(f"{item['name']} ({meta})" if meta else item["name"])
            if items:
                return items, "; ".join(parts)
    except (json.JSONDecodeError, TypeError):
        pass
    return [], raw_text


@router.post("", status_code=status.HTTP_201_CREATED)
def create_prescription(
    payload: schemas.PrescriptionCreate,
    user: models.User = Depends(require_roles("doctor")),
    db: Session = Depends(get_db),
):
    doctor = db.query(models.Doctor).filter(models.Doctor.user_id == user.id).first()
    patient = db.query(models.Patient).filter(models.Patient.id == payload.patient_id).first()
    if not doctor or not patient:
        raise HTTPException(status_code=404, detail="Doctor or patient not found")
    if payload.appointment_id is not None:
        appt = db.query(models.Appointment).filter(
            models.Appointment.id == payload.appointment_id,
            models.Appointment.doctor_id == doctor.id,
            models.Appointment.patient_id == patient.id,
        ).first()
        if not appt:
            raise HTTPException(status_code=403, detail="Appointment not found for this doctor and patient")

    if isinstance(payload.medications, list):
        cleaned = [
            {
                "name": m.name.strip(),
                "dosage": m.dosage.strip(),
                "frequency": m.frequency.strip(),
                "duration": m.duration.strip(),
                "timing": (m.timing or "After Food").strip() or "After Food",
            }
            for m in payload.medications
            if m.name.strip()
        ]
        if not cleaned:
            raise HTTPException(status_code=400, detail="Add at least one medicine with a name")
        stored_medications = json.dumps(cleaned)
    else:
        stored_medications = payload.medications.strip()
        if not stored_medications:
            raise HTTPException(status_code=400, detail="Medications cannot be empty")

    rx = models.Prescription(
        patient_id=patient.id,
        doctor_id=doctor.id,
        appointment_id=payload.appointment_id,
        medications=stored_medications,
        instructions=(payload.instructions or "").strip(),
        follow_up_date=payload.follow_up_date or "",
    )
    db.add(rx)
    if payload.follow_up_date:
        db.add(
            models.Followup(
                patient_id=patient.id,
                doctor_id=doctor.id,
                due_date=payload.follow_up_date,
                notes="Follow-up from digital prescription",
            )
        )
    db.add(
        models.Notification(
            user_id=patient.user_id,
            title="New Prescription Issued",
            message=f"{user.full_name} issued a new digital prescription.",
        )
    )
    db.commit()
    db.refresh(rx)
    log_audit(db, user.id, "PRESCRIPTION_CREATED", "prescription", str(rx.id))

    meds_list, meds_summary = parse_medications(rx.medications)
    return {
        "id": rx.id,
        "patient_id": rx.patient_id,
        "medications": meds_list,
        "medications_summary": meds_summary,
        "instructions": rx.instructions,
        "follow_up_date": rx.follow_up_date,
        "created_at": rx.created_at.strftime("%Y-%m-%d"),
    }


@router.get("")
def list_prescriptions(
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(models.Prescription)
    if user.role == "patient":
        p = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
        if not p:
            return []
        query = query.filter(models.Prescription.patient_id == p.id)
    elif user.role == "doctor":
        d = db.query(models.Doctor).filter(models.Doctor.user_id == user.id).first()
        if not d:
            return []
        query = query.filter(models.Prescription.doctor_id == d.id)
    elif user.role != "admin":
        raise HTTPException(status_code=403, detail="Access denied")

    rows = query.order_by(models.Prescription.created_at.desc()).all()
    results = []
    for rx in rows:
        d = db.query(models.Doctor).filter(models.Doctor.id == rx.doctor_id).first()
        du = db.query(models.User).filter(models.User.id == d.user_id).first() if d else None
        p = db.query(models.Patient).filter(models.Patient.id == rx.patient_id).first()
        pu = db.query(models.User).filter(models.User.id == p.user_id).first() if p else None
        meds_list, meds_summary = parse_medications(rx.medications)
        results.append(
            {
                "id": rx.id,
                "patient_id": rx.patient_id,
                "patient_name": pu.full_name if pu else "Patient",
                "doctor_name": du.full_name if du else "Doctor",
                "medications": meds_list,
                "medications_summary": meds_summary,
                "instructions": rx.instructions,
                "follow_up_date": rx.follow_up_date,
                "created_at": rx.created_at.strftime("%Y-%m-%d"),
            }
        )
    return results


@router.get("/{prescription_id}/pdf")
def export_prescription_pdf(
    prescription_id: int,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rx = db.query(models.Prescription).filter(models.Prescription.id == prescription_id).first()
    if not rx:
        raise HTTPException(status_code=404, detail="Prescription not found")

    if user.role == "patient":
        p = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
        if not p or rx.patient_id != p.id:
            raise HTTPException(status_code=403, detail="Access denied to this prescription")
    elif user.role == "doctor":
        d = db.query(models.Doctor).filter(models.Doctor.user_id == user.id).first()
        if not d or rx.doctor_id != d.id:
            raise HTTPException(status_code=403, detail="Access denied to this prescription")
    elif user.role != "admin":
        raise HTTPException(status_code=403, detail="Access denied to this prescription")

    patient = db.query(models.Patient).filter(models.Patient.id == rx.patient_id).first()
    patient_user = db.query(models.User).filter(models.User.id == patient.user_id).first() if patient else None
    doctor = db.query(models.Doctor).filter(models.Doctor.id == rx.doctor_id).first()
    doctor_user = db.query(models.User).filter(models.User.id == doctor.user_id).first() if doctor else None

    meds_list, meds_summary = parse_medications(rx.medications)

    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=16)
    pdf.add_page()

    # Header Banner
    pdf.set_fill_color(2, 132, 199)  # sky-600
    pdf.rect(0, 0, 210, 28, style="F")
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("helvetica", "B", 18)
    pdf.set_xy(14, 7)
    pdf.cell(0, 8, "MediConnect", ln=True)
    pdf.set_font("helvetica", "", 9)
    pdf.set_x(14)
    pdf.cell(0, 5, "Digital Healthcare Prescription", ln=True)

    pdf.set_xy(140, 8)
    pdf.set_font("helvetica", "B", 11)
    pdf.cell(56, 6, _safe_pdf_text(f"Rx ID: RX-{rx.id:05d}"), align="R", ln=True)
    pdf.set_x(140)
    pdf.set_font("helvetica", "", 9)
    pdf.cell(56, 5, _safe_pdf_text(f"Date: {rx.created_at.strftime('%Y-%m-%d')}"), align="R", ln=True)

    # Doctor & Clinic Info
    pdf.set_text_color(15, 23, 42)
    pdf.set_y(36)
    doc_name = doctor_user.full_name if doctor_user else "Doctor"
    verified_badge = "  [VERIFIED]" if (doctor_user and doctor_user.is_verified) else ""
    pdf.set_font("helvetica", "B", 13)
    pdf.cell(0, 7, _safe_pdf_text(f"{doc_name}{verified_badge}"), ln=True)
    pdf.set_font("helvetica", "", 10)
    pdf.set_text_color(71, 85, 105)
    if doctor:
        pdf.cell(0, 5, _safe_pdf_text(f"{doctor.specialization} | {doctor.qualification}"), ln=True)
        pdf.cell(0, 5, _safe_pdf_text(f"Clinic: {doctor.clinic_location}"), ln=True)

    # Divider
    pdf.ln(3)
    pdf.set_draw_color(203, 213, 225)
    pdf.line(10, pdf.get_y(), 200, pdf.get_y())
    pdf.ln(4)

    # Patient & Follow-up Box
    pdf.set_fill_color(248, 250, 252)
    box_y = pdf.get_y()
    pdf.rect(10, box_y, 190, 18, style="F")
    pdf.set_xy(14, box_y + 3)
    pdf.set_font("helvetica", "B", 10)
    pdf.set_text_color(15, 23, 42)
    pdf.cell(110, 6, _safe_pdf_text(f"Patient: {patient_user.full_name if patient_user else 'Patient'}"))
    pdf.cell(72, 6, _safe_pdf_text(f"Follow-up: {rx.follow_up_date or 'Not scheduled'}"), align="R", ln=True)
    pdf.set_x(14)
    pdf.set_font("helvetica", "", 9)
    pdf.set_text_color(71, 85, 105)
    pdf.cell(182, 5, _safe_pdf_text(f"Email: {patient_user.email if patient_user else '-'}"), ln=True)

    # Medications Section
    pdf.ln(10)
    pdf.set_font("helvetica", "B", 12)
    pdf.set_text_color(15, 23, 42)
    pdf.cell(0, 7, "Prescribed Medications", ln=True)
    pdf.ln(1)

    if meds_list:
        col_widths = [58, 30, 38, 28, 36]
        headers = ["Medicine", "Dosage", "Frequency", "Duration", "Timing"]
        pdf.set_fill_color(241, 245, 249)
        pdf.set_draw_color(203, 213, 225)
        pdf.set_font("helvetica", "B", 9)
        for w, h in zip(col_widths, headers):
            pdf.cell(w, 8, h, border=1, fill=True)
        pdf.ln()

        pdf.set_font("helvetica", "", 9)
        for item in meds_list:
            vals = [
                _safe_pdf_text(item["name"]),
                _safe_pdf_text(item["dosage"] or "-"),
                _safe_pdf_text(item["frequency"] or "-"),
                _safe_pdf_text(item["duration"] or "-"),
                _safe_pdf_text(item["timing"] or "-"),
            ]
            for w, v in zip(col_widths, vals):
                pdf.cell(w, 8, v[:32], border=1)
            pdf.ln()
    else:
        pdf.set_font("helvetica", "", 10)
        pdf.multi_cell(0, 6, _safe_pdf_text(meds_summary))

    # Notes / Advice
    pdf.ln(6)
    pdf.set_font("helvetica", "B", 11)
    pdf.set_text_color(15, 23, 42)
    pdf.cell(0, 6, "Advice & Instructions", ln=True)
    pdf.set_font("helvetica", "", 10)
    pdf.set_text_color(51, 65, 85)
    pdf.multi_cell(0, 6, _safe_pdf_text(rx.instructions or "No additional instructions."))

    # Footer
    pdf.ln(12)
    pdf.set_draw_color(226, 232, 240)
    pdf.line(10, pdf.get_y(), 200, pdf.get_y())
    pdf.ln(3)
    pdf.set_font("helvetica", "I", 8)
    pdf.set_text_color(100, 116, 139)
    pdf.multi_cell(
        0,
        4,
        "This digitally generated prescription is issued via MediConnect. "
        "Please consult your physician or pharmacist before altering dosage or stopping medication.",
    )

    log_audit(db, user.id, "PRESCRIPTION_EXPORTED", "prescription", str(rx.id))
    pdf_bytes = bytes(pdf.output())
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="MediConnect_Rx_{rx.id}.pdf"'},
    )
