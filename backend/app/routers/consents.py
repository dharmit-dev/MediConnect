from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from ..database import get_db
from .. import models, schemas
from ..security import log_audit, require_roles

router = APIRouter(prefix="/consents", tags=["Consents"])


@router.get("")
def list_consents(
    user: models.User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
):
    patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
    if not patient:
        return []

    providers = (
        db.query(models.User)
        .filter(models.User.role.in_(["doctor", "lab"]), models.User.is_verified.is_(True))
        .order_by(models.User.role, models.User.full_name)
        .all()
    )
    logs = (
        db.query(models.ConsentLog)
        .filter(models.ConsentLog.patient_id == patient.id)
        .order_by(models.ConsentLog.created_at.desc())
        .all()
    )
    latest_by_grantee: dict[int, models.ConsentLog] = {}
    for entry in logs:
        if entry.granted_to_user_id not in latest_by_grantee:
            latest_by_grantee[entry.granted_to_user_id] = entry

    results = []
    for prov in providers:
        subtitle = ""
        if prov.role == "doctor" and prov.doctor_profile:
            subtitle = prov.doctor_profile.specialization
        elif prov.role == "lab" and prov.lab_profile:
            subtitle = prov.lab_profile.lab_name

        log = latest_by_grantee.get(prov.id)
        granted = bool(log.granted) if log else False
        results.append(
            {
                "grantee_user_id": prov.id,
                "full_name": prov.full_name,
                "role": prov.role,
                "subtitle": subtitle,
                "granted": granted,
                "status": "granted" if granted else "revoked",
                "updated_at": log.created_at.strftime("%Y-%m-%d %H:%M") if log else None,
            }
        )
    return results


@router.post("/toggle")
def toggle_consent(
    payload: schemas.ConsentToggle,
    user: models.User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
):
    patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient profile not found")

    grantee = (
        db.query(models.User)
        .filter(models.User.id == payload.grantee_user_id, models.User.role.in_(["doctor", "lab"]))
        .first()
    )
    if not grantee:
        raise HTTPException(status_code=404, detail="Doctor or laboratory user not found")

    existing = (
        db.query(models.ConsentLog)
        .filter(
            models.ConsentLog.patient_id == patient.id,
            models.ConsentLog.granted_to_user_id == grantee.id,
        )
        .first()
    )
    now = datetime.utcnow()
    if existing:
        existing.granted = payload.granted
        existing.created_at = now
        entry = existing
    else:
        entry = models.ConsentLog(
            patient_id=patient.id,
            granted_to_user_id=grantee.id,
            purpose="Patient portal access control",
            granted=payload.granted,
            created_at=now,
        )
        db.add(entry)

    db.commit()
    db.refresh(entry)
    action = "CONSENT_GRANTED" if payload.granted else "CONSENT_REVOKED"
    log_audit(
        db,
        user.id,
        action,
        "consent",
        str(grantee.id),
        f"{grantee.full_name} ({grantee.role})",
    )
    return {
        "grantee_user_id": grantee.id,
        "granted": entry.granted,
        "status": "granted" if entry.granted else "revoked",
        "updated_at": entry.created_at.strftime("%Y-%m-%d %H:%M"),
    }
