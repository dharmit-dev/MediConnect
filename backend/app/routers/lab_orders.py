from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session
from ..database import get_db
from .. import models, schemas
from ..security import get_current_user, log_audit, require_roles

router = APIRouter(prefix="/lab-orders", tags=["Lab Orders"])
VALID_STATUSES = {"ordered", "sample_collected", "completed"}


def _serialize_order(db: Session, order: models.LabOrder) -> dict:
    p = db.query(models.Patient).filter(models.Patient.id == order.patient_id).first()
    pu = db.query(models.User).filter(models.User.id == p.user_id).first() if p else None
    d = db.query(models.Doctor).filter(models.Doctor.id == order.doctor_id).first()
    du = db.query(models.User).filter(models.User.id == d.user_id).first() if d else None
    lab = db.query(models.Laboratory).filter(models.Laboratory.id == order.lab_id).first() if order.lab_id else None
    return {
        "id": order.id,
        "patient_id": order.patient_id,
        "patient_name": pu.full_name if pu else "Patient",
        "doctor_id": order.doctor_id,
        "doctor_name": du.full_name if du else "Doctor",
        "lab_id": order.lab_id,
        "lab_name": lab.lab_name if lab else "Any Accredited Lab",
        "test_name": order.test_name,
        "notes": order.notes or "",
        "status": order.status,
        "lab_report_id": order.lab_report_id,
        "created_at": order.created_at.strftime("%Y-%m-%d") if order.created_at else "",
        "updated_at": order.updated_at.strftime("%Y-%m-%d %H:%M") if order.updated_at else "",
    }


@router.post("", status_code=status.HTTP_201_CREATED)
def create_lab_order(
    payload: schemas.LabOrderCreate,
    user: models.User = Depends(require_roles("doctor")),
    db: Session = Depends(get_db),
):
    doctor = db.query(models.Doctor).filter(models.Doctor.user_id == user.id).first()
    patient = db.query(models.Patient).filter(models.Patient.id == payload.patient_id).first()
    if not doctor or not patient:
        raise HTTPException(status_code=404, detail="Doctor or patient not found")

    test_name = payload.test_name.strip()
    if not test_name:
        raise HTTPException(status_code=400, detail="Test name is required")

    has_appt = db.query(models.Appointment).filter(
        models.Appointment.doctor_id == doctor.id,
        models.Appointment.patient_id == patient.id,
    ).first()
    has_consent = db.query(models.ConsentLog).filter(
        models.ConsentLog.patient_id == patient.id,
        models.ConsentLog.granted_to_user_id == user.id,
        models.ConsentLog.granted.is_(True),
    ).first()
    revoked = db.query(models.ConsentLog).filter(
        models.ConsentLog.patient_id == patient.id,
        models.ConsentLog.granted_to_user_id == user.id,
        models.ConsentLog.granted.is_(False),
    ).first()
    if revoked or not (has_appt or has_consent):
        raise HTTPException(status_code=403, detail="No active care relationship or consent for this patient")

    if payload.lab_id is not None:
        lab = db.query(models.Laboratory).filter(models.Laboratory.id == payload.lab_id).first()
        if not lab:
            raise HTTPException(status_code=404, detail="Selected laboratory not found")

    order = models.LabOrder(
        patient_id=patient.id,
        doctor_id=doctor.id,
        lab_id=payload.lab_id,
        test_name=test_name,
        notes=(payload.notes or "").strip(),
        status="ordered",
    )
    db.add(order)
    db.add(
        models.Notification(
            user_id=patient.user_id,
            title="New Lab Test Ordered",
            message=f"{user.full_name} ordered: {test_name}.",
        )
    )
    db.commit()
    db.refresh(order)
    log_audit(db, user.id, "LAB_ORDER_CREATED", "lab_order", str(order.id), test_name)
    return _serialize_order(db, order)


@router.get("")
def list_lab_orders(
    user: models.User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(models.LabOrder)
    if user.role == "doctor":
        doc = db.query(models.Doctor).filter(models.Doctor.user_id == user.id).first()
        if not doc:
            return []
        query = query.filter(models.LabOrder.doctor_id == doc.id)
    elif user.role == "patient":
        p = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
        if not p:
            return []
        query = query.filter(models.LabOrder.patient_id == p.id)
    elif user.role == "lab":
        lab = db.query(models.Laboratory).filter(models.Laboratory.user_id == user.id).first()
        if not lab:
            return []
        consented_pids = [
            r[0]
            for r in db.query(models.ConsentLog.patient_id)
            .filter(models.ConsentLog.granted_to_user_id == user.id, models.ConsentLog.granted.is_(True))
            .all()
        ]
        revoked_pids = {
            r[0]
            for r in db.query(models.ConsentLog.patient_id)
            .filter(models.ConsentLog.granted_to_user_id == user.id, models.ConsentLog.granted.is_(False))
            .all()
        }
        if consented_pids:
            query = query.filter(
                or_(
                    models.LabOrder.lab_id == lab.id,
                    (models.LabOrder.lab_id.is_(None) & models.LabOrder.patient_id.in_(consented_pids)),
                )
            )
        else:
            query = query.filter(models.LabOrder.lab_id == lab.id)
        if revoked_pids:
            query = query.filter(~models.LabOrder.patient_id.in_(revoked_pids))
    elif user.role != "admin":
        raise HTTPException(status_code=403, detail="Access denied")

    rows = query.order_by(models.LabOrder.created_at.desc()).all()
    return [_serialize_order(db, o) for o in rows]


@router.patch("/{order_id}/status")
def update_lab_order_status(
    order_id: int,
    payload: schemas.LabOrderStatusUpdate,
    user: models.User = Depends(require_roles("lab")),
    db: Session = Depends(get_db),
):
    if payload.status not in VALID_STATUSES:
        raise HTTPException(status_code=400, detail="Invalid status")

    lab = db.query(models.Laboratory).filter(models.Laboratory.user_id == user.id).first()
    if not lab:
        raise HTTPException(status_code=404, detail="Laboratory profile not found")

    order = db.query(models.LabOrder).filter(models.LabOrder.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Lab order not found")

    if order.lab_id is not None and order.lab_id != lab.id:
        raise HTTPException(status_code=403, detail="This order is assigned to another laboratory")

    revoked = db.query(models.ConsentLog).filter(
        models.ConsentLog.patient_id == order.patient_id,
        models.ConsentLog.granted_to_user_id == user.id,
        models.ConsentLog.granted.is_(False),
    ).first()
    if revoked:
        raise HTTPException(status_code=403, detail="Patient consent has been revoked")

    if order.lab_id is None:
        order.lab_id = lab.id
    order.status = payload.status
    order.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(order)
    log_audit(db, user.id, "LAB_ORDER_UPDATED", "lab_order", str(order.id), f"status={order.status}")
    return _serialize_order(db, order)
