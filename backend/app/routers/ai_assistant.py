from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from ..ai_service import analyze_medical_report
from ..database import get_db
from .. import models, schemas
from ..security import get_current_user, log_audit

router = APIRouter(prefix="/ai", tags=["AI Healthcare Assistant"])


@router.post("/explain-report")
def explain_report(
    payload: schemas.ReportExplainRequest,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    text = payload.raw_text or ""
    if payload.report_id:
        report = db.query(models.LabReport).filter(models.LabReport.id == payload.report_id).first()
        if not report:
            raise HTTPException(status_code=404, detail="Lab report not found")
        if user.role == "patient":
            p = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
            if not p or report.patient_id != p.id:
                raise HTTPException(status_code=403, detail="BOLA Protection: Access denied to this report")
        elif user.role == "lab":
            lab = db.query(models.Laboratory).filter(models.Laboratory.user_id == user.id).first()
            revoked = db.query(models.ConsentLog).filter(
                models.ConsentLog.patient_id == report.patient_id,
                models.ConsentLog.granted_to_user_id == user.id,
                models.ConsentLog.granted.is_(False),
            ).first()
            if not lab or report.lab_id != lab.id or revoked:
                raise HTTPException(status_code=403, detail="BOLA Protection: Access denied to this report")
        elif user.role == "doctor":
            doc = db.query(models.Doctor).filter(models.Doctor.user_id == user.id).first()
            has_appt = doc and db.query(models.Appointment).filter(
                models.Appointment.doctor_id == doc.id, models.Appointment.patient_id == report.patient_id
            ).first()
            has_consent = db.query(models.ConsentLog).filter(
                models.ConsentLog.patient_id == report.patient_id, models.ConsentLog.granted_to_user_id == user.id, models.ConsentLog.granted.is_(True)
            ).first()
            revoked = db.query(models.ConsentLog).filter(
                models.ConsentLog.patient_id == report.patient_id,
                models.ConsentLog.granted_to_user_id == user.id,
                models.ConsentLog.granted.is_(False),
            ).first()
            if revoked or not (has_appt or has_consent):
                raise HTTPException(status_code=403, detail="BOLA Protection: Access denied to this report")
        text = report.extracted_text or text
        log_audit(db, user.id, "REPORT_EXPLAINED", "lab_report", str(report.id))

    if not text.strip():
        raise HTTPException(status_code=400, detail="Provide report_id or raw_text to analyze")

    if not payload.report_id:
        log_audit(db, user.id, "REPORT_EXPLAINED", "lab_report", "raw_text")

    return analyze_medical_report(text)


@router.post("/explain-text")
def explain_text(
    payload: schemas.ReportExplainRequest,
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    text = (payload.raw_text or "").strip()
    if not text:
        raise HTTPException(status_code=400, detail="Provide raw_text to analyze")
    log_audit(db, user.id, "REPORT_EXPLAINED", "lab_report", "raw_text")
    return analyze_medical_report(text)
