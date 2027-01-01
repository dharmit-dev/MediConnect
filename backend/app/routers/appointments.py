from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from ..database import get_db
from .. import models, schemas
from ..security import get_current_user, log_audit, require_roles

router = APIRouter(prefix="/appointments", tags=["Appointments"])


@router.post("", status_code=status.HTTP_201_CREATED)
def book_appointment(
    payload: schemas.AppointmentCreate,
    user: models.User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
):
    patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
    doctor = db.query(models.Doctor).filter(models.Doctor.id == payload.doctor_id).first()
    if not patient or not doctor:
        raise HTTPException(status_code=404, detail="Patient or doctor profile not found")

    appt = models.Appointment(
        patient_id=patient.id,
        doctor_id=doctor.id,
        appointment_date=payload.appointment_date,
        time_slot=payload.time_slot,
        reason=payload.reason or "",
        status="scheduled",
    )
    db.add(appt)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="That time slot is already booked for this doctor")

    db.refresh(appt)
    db.add(
        models.Notification(
            user_id=user.id,
            title="Appointment Confirmed",
            message=f"Booked for {appt.appointment_date} at {appt.time_slot}.",
        )
    )
    db.commit()
    log_audit(db, user.id, "BOOK_APPOINTMENT", "appointment", str(appt.id))
    return {"id": appt.id, "status": appt.status, "appointment_date": appt.appointment_date, "time_slot": appt.time_slot}


@router.get("")
def list_appointments(
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(models.Appointment)
    if user.role == "patient":
        p = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
        if not p:
            return []
        query = query.filter(models.Appointment.patient_id == p.id)
    elif user.role == "doctor":
        d = db.query(models.Doctor).filter(models.Doctor.user_id == user.id).first()
        if not d:
            return []
        query = query.filter(models.Appointment.doctor_id == d.id)
    elif user.role != "admin":
        return []

    rows = query.order_by(models.Appointment.appointment_date.desc()).all()
    results = []
    for a in rows:
        p = db.query(models.Patient).filter(models.Patient.id == a.patient_id).first()
        pu = db.query(models.User).filter(models.User.id == p.user_id).first() if p else None
        d = db.query(models.Doctor).filter(models.Doctor.id == a.doctor_id).first()
        du = db.query(models.User).filter(models.User.id == d.user_id).first() if d else None
        results.append(
            {
                "id": a.id,
                "patient_id": a.patient_id,
                "patient_name": pu.full_name if pu else "Patient",
                "doctor_id": a.doctor_id,
                "doctor_name": du.full_name if du else "Doctor",
                "appointment_date": a.appointment_date,
                "time_slot": a.time_slot,
                "reason": a.reason,
                "status": a.status,
            }
        )
    return results


@router.patch("/{appointment_id}/status")
def update_status(
    appointment_id: int,
    payload: schemas.AppointmentStatusUpdate,
    user: models.User = Depends(require_roles("patient", "doctor", "admin")),
    db: Session = Depends(get_db),
):
    if payload.status not in {"scheduled", "completed", "cancelled"}:
        raise HTTPException(status_code=400, detail="Invalid status")
    appt = db.query(models.Appointment).filter(models.Appointment.id == appointment_id).first()
    if not appt:
        raise HTTPException(status_code=404, detail="Appointment not found")

    if user.role == "patient":
        p = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
        if not p or appt.patient_id != p.id:
            raise HTTPException(status_code=403, detail="Not authorized to modify this appointment")
    elif user.role == "doctor":
        d = db.query(models.Doctor).filter(models.Doctor.user_id == user.id).first()
        if not d or appt.doctor_id != d.id:
            raise HTTPException(status_code=403, detail="Not authorized to modify this appointment")

    appt.status = payload.status
    db.commit()
    log_audit(db, user.id, "UPDATE_APPOINTMENT_STATUS", "appointment", str(appt.id), payload.status)
    return {"id": appt.id, "status": appt.status}
