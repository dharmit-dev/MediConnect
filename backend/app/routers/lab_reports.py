import uuid
from datetime import datetime
from pathlib import Path
from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session
from ..ai_service import analyze_medical_report, extract_text_from_file
from ..config import settings
from ..database import get_db
from .. import models
from ..security import get_current_user, log_audit, require_roles

router = APIRouter(prefix="/lab-reports", tags=["Lab Reports"])
MAX_UPLOAD_BYTES = 10 * 1024 * 1024


@router.post("/upload", status_code=status.HTTP_201_CREATED)
async def upload_report(
    test_name: str = Form(...),
    patient_id: int = Form(default=0),
    order_id: int = Form(default=0),
    file: UploadFile = File(...),
    user: models.User = Depends(require_roles("lab", "patient")),
    db: Session = Depends(get_db),
):
    if user.role == "patient":
        patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
        lab_id = None
    else:
        patient = db.query(models.Patient).filter(models.Patient.id == patient_id).first()
        lab = db.query(models.Laboratory).filter(models.Laboratory.user_id == user.id).first()
        lab_id = lab.id if lab else None

    if not patient:
        raise HTTPException(status_code=404, detail="Target patient not found")

    ext = Path(file.filename or "").suffix.lower()
    if ext not in {".pdf", ".txt"}:
        raise HTTPException(status_code=400, detail="Only .pdf and .txt files are allowed")
    content = await file.read()
    if len(content) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="File exceeds 10 MB limit")
    safe_name = f"{uuid.uuid4().hex}{ext}"
    save_path = settings.UPLOAD_DIR / safe_name
    save_path.write_bytes(content)

    extracted = extract_text_from_file(str(save_path))
    ai_res = analyze_medical_report(extracted)

    report = models.LabReport(
        patient_id=patient.id,
        lab_id=lab_id,
        test_name=test_name.strip(),
        file_path=safe_name,
        extracted_text=extracted,
        ai_summary=ai_res["summary"],
        status="uploaded",
    )
    db.add(report)
    db.add(
        models.Notification(
            user_id=patient.user_id,
            title="New Lab Report Uploaded",
            message=f"'{test_name}' is now available with an AI plain-language summary.",
        )
    )
    db.commit()
    db.refresh(report)
    log_audit(db, user.id, "REPORT_UPLOADED", "lab_report", str(report.id), test_name)

    if order_id and user.role == "lab":
        order = (
            db.query(models.LabOrder)
            .filter(models.LabOrder.id == order_id, models.LabOrder.patient_id == patient.id)
            .first()
        )
        if order and (order.lab_id is None or order.lab_id == lab_id):
            if order.lab_id is None and lab_id is not None:
                order.lab_id = lab_id
            order.lab_report_id = report.id
            order.status = "completed"
            order.updated_at = datetime.utcnow()
            db.commit()
            log_audit(db, user.id, "LAB_ORDER_COMPLETED", "lab_order", str(order.id), f"report#{report.id}")

    return {
        "id": report.id,
        "test_name": report.test_name,
        "ai_summary": report.ai_summary,
        "status": report.status,
    }


@router.get("")
def list_reports(
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(models.LabReport)
    if user.role == "patient":
        p = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
        if not p:
            return []
        query = query.filter(models.LabReport.patient_id == p.id)
    elif user.role == "lab":
        lab = db.query(models.Laboratory).filter(models.Laboratory.user_id == user.id).first()
        if not lab:
            return []
        revoked_pids = {
            r[0]
            for r in db.query(models.ConsentLog.patient_id)
            .filter(models.ConsentLog.granted_to_user_id == user.id, models.ConsentLog.granted.is_(False))
            .all()
        }
        query = query.filter(models.LabReport.lab_id == lab.id)
        if revoked_pids:
            query = query.filter(~models.LabReport.patient_id.in_(revoked_pids))
    elif user.role == "doctor":
        doc = db.query(models.Doctor).filter(models.Doctor.user_id == user.id).first()
        if not doc:
            return []
        appt_pids = [r[0] for r in db.query(models.Appointment.patient_id).filter(models.Appointment.doctor_id == doc.id).all()]
        consent_pids = [r[0] for r in db.query(models.ConsentLog.patient_id).filter(models.ConsentLog.granted_to_user_id == user.id, models.ConsentLog.granted.is_(True)).all()]
        revoked_pids = {
            r[0]
            for r in db.query(models.ConsentLog.patient_id)
            .filter(models.ConsentLog.granted_to_user_id == user.id, models.ConsentLog.granted.is_(False))
            .all()
        }
        allowed_pids = set(appt_pids + consent_pids) - revoked_pids
        if not allowed_pids:
            return []
        query = query.filter(models.LabReport.patient_id.in_(allowed_pids))
    elif user.role != "admin":
        return []

    rows = query.order_by(models.LabReport.created_at.desc()).all()
    log_audit(db, user.id, "REPORT_VIEWED", "lab_report", "list", f"{len(rows)} report(s) viewed")
    return [
        {
            "id": r.id,
            "patient_id": r.patient_id,
            "test_name": r.test_name,
            "status": r.status,
            "ai_summary": r.ai_summary,
            "extracted_text": r.extracted_text,
            "created_at": r.created_at.strftime("%Y-%m-%d"),
        }
        for r in rows
    ]
