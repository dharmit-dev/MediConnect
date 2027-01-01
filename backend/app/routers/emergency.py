import secrets
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from ..database import get_db
from .. import models, schemas
from ..security import log_audit, require_roles
from .prescriptions import parse_medications

router = APIRouter(tags=["Emergency Card"])


def _new_token() -> str:
    return secrets.token_urlsafe(24)


def _serialize_card(card: models.EmergencyCard) -> dict:
    return {
        "id": card.id,
        "patient_id": card.patient_id,
        "token": card.token,
        "is_active": bool(card.is_active),
        "blood_group": card.blood_group or "",
        "allergies": card.allergies or "None reported",
        "emergency_contact_name": card.emergency_contact_name or "",
        "emergency_contact_phone": card.emergency_contact_phone or "",
        "critical_notes": card.critical_notes or "",
        "updated_at": card.updated_at.strftime("%Y-%m-%d %H:%M") if card.updated_at else "",
    }


def _get_or_create_card(db: Session, patient: models.Patient) -> models.EmergencyCard:
    card = (
        db.query(models.EmergencyCard)
        .filter(models.EmergencyCard.patient_id == patient.id)
        .first()
    )
    if not card:
        card = models.EmergencyCard(
            patient_id=patient.id,
            token=_new_token(),
            is_active=True,
            blood_group=patient.blood_group or "",
            allergies=patient.allergies or "None reported",
            emergency_contact_name="",
            emergency_contact_phone="",
            critical_notes="",
            updated_at=datetime.utcnow(),
        )
        db.add(card)
        db.commit()
        db.refresh(card)
    return card


@router.get("/emergency-card/me")
def get_my_emergency_card(
    user: models.User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
):
    patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient profile not found")
    card = _get_or_create_card(db, patient)
    return _serialize_card(card)


@router.put("/emergency-card/me")
def update_my_emergency_card(
    payload: schemas.EmergencyCardUpdate,
    user: models.User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
):
    patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient profile not found")
    card = _get_or_create_card(db, patient)

    card.blood_group = (payload.blood_group or "").strip()
    card.allergies = (payload.allergies or "").strip() or "None reported"
    card.emergency_contact_name = (payload.emergency_contact_name or "").strip()
    card.emergency_contact_phone = (payload.emergency_contact_phone or "").strip()
    card.critical_notes = (payload.critical_notes or "").strip()
    card.updated_at = datetime.utcnow()

    db.commit()
    db.refresh(card)
    log_audit(db, user.id, "EMERGENCY_CARD_UPDATED", "emergency_card", str(card.id))
    return _serialize_card(card)


@router.post("/emergency-card/regenerate")
def regenerate_emergency_card(
    user: models.User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
):
    patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient profile not found")
    card = _get_or_create_card(db, patient)

    card.token = _new_token()
    card.is_active = True
    card.updated_at = datetime.utcnow()

    db.commit()
    db.refresh(card)
    log_audit(db, user.id, "EMERGENCY_CARD_ROTATED", "emergency_card", str(card.id))
    return _serialize_card(card)


@router.post("/emergency-card/revoke")
def revoke_emergency_card(
    user: models.User = Depends(require_roles("patient")),
    db: Session = Depends(get_db),
):
    patient = db.query(models.Patient).filter(models.Patient.user_id == user.id).first()
    if not patient:
        raise HTTPException(status_code=404, detail="Patient profile not found")
    card = _get_or_create_card(db, patient)

    card.is_active = False
    card.updated_at = datetime.utcnow()

    db.commit()
    db.refresh(card)
    log_audit(db, user.id, "EMERGENCY_CARD_REVOKED", "emergency_card", str(card.id))
    return _serialize_card(card)


@router.get("/emergency/{token}")
def view_public_emergency_card(
    token: str,
    db: Session = Depends(get_db),
):
    card = (
        db.query(models.EmergencyCard)
        .filter(models.EmergencyCard.token == token, models.EmergencyCard.is_active.is_(True))
        .first()
    )
    if not card:
        raise HTTPException(status_code=404, detail="Emergency card not found or revoked")

    patient = db.query(models.Patient).filter(models.Patient.id == card.patient_id).first()
    patient_user = db.query(models.User).filter(models.User.id == patient.user_id).first() if patient else None

    recent_rxs = (
        db.query(models.Prescription)
        .filter(models.Prescription.patient_id == card.patient_id)
        .order_by(models.Prescription.created_at.desc())
        .limit(5)
        .all()
    )
    active_medications: list[dict] = []
    seen: set[str] = set()
    for rx in recent_rxs:
        meds_list, meds_summary = parse_medications(rx.medications)
        if meds_list:
            for m in meds_list:
                key = f"{m['name'].lower()}|{m['dosage'].lower()}"
                if key not in seen:
                    seen.add(key)
                    active_medications.append(m)
        elif meds_summary and meds_summary.lower() not in seen:
            seen.add(meds_summary.lower())
            active_medications.append({"name": meds_summary, "dosage": "", "frequency": "", "duration": "", "timing": ""})

    log_audit(db, None, "EMERGENCY_CARD_VIEWED", "emergency_card", str(card.id), "Public QR scan")

    return {
        "patient_name": patient_user.full_name if patient_user else "Patient",
        "blood_group": card.blood_group or "Not specified",
        "allergies": card.allergies or "None reported",
        "emergency_contact_name": card.emergency_contact_name or "",
        "emergency_contact_phone": card.emergency_contact_phone or "",
        "critical_notes": card.critical_notes or "",
        "active_medications": active_medications,
        "updated_at": card.updated_at.strftime("%Y-%m-%d %H:%M") if card.updated_at else "",
    }
