from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from ..database import get_db
from .. import models

router = APIRouter(prefix="/doctors", tags=["Doctors"])


@router.get("")
def list_doctors(
    specialization: str = Query(default=""),
    q: str = Query(default=""),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(models.Doctor, models.User)
        .join(models.User, models.Doctor.user_id == models.User.id)
        .filter(models.User.is_verified.is_(True))
        .all()
    )
    results = []
    q_norm = q.strip().lower()
    spec_norm = specialization.strip().lower()
    for doc, usr in rows:
        if spec_norm and spec_norm not in doc.specialization.lower():
            continue
        if (
            q_norm
            and q_norm not in usr.full_name.lower()
            and q_norm not in doc.clinic_location.lower()
            and q_norm not in doc.specialization.lower()
        ):
            continue
        results.append(
            {
                "id": doc.id,
                "user_id": usr.id,
                "full_name": usr.full_name,
                "specialization": doc.specialization,
                "qualification": doc.qualification,
                "clinic_location": doc.clinic_location,
                "consultation_fee": doc.consultation_fee,
                "available_days": doc.available_days,
                "is_verified": usr.is_verified,
            }
        )
    return results
