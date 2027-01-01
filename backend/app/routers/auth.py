from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from ..database import get_db
from .. import models, schemas
from ..security import create_access_token, get_current_user, hash_password, log_audit, verify_password

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: schemas.UserRegister, db: Session = Depends(get_db)):
    if payload.role not in {"patient", "doctor", "lab"}:
        raise HTTPException(status_code=400, detail="Role must be patient, doctor, or lab")
    existing = db.query(models.User).filter(models.User.email == payload.email.lower()).first()
    if existing:
        raise HTTPException(status_code=409, detail="Email is already registered")

    user = models.User(
        full_name=payload.full_name.strip(),
        email=payload.email.lower(),
        password_hash=hash_password(payload.password),
        role=payload.role,
        is_verified=(payload.role == "patient"),
    )
    db.add(user)
    db.flush()

    if payload.role == "patient":
        db.add(models.Patient(user_id=user.id, phone=payload.phone or ""))
    elif payload.role == "doctor":
        db.add(
            models.Doctor(
                user_id=user.id,
                specialization=payload.specialization or "General Physician",
                clinic_location=payload.clinic_location or "Anand, Gujarat",
            )
        )
    elif payload.role == "lab":
        db.add(models.Laboratory(user_id=user.id, lab_name=payload.lab_name or payload.full_name))

    db.commit()
    db.refresh(user)
    log_audit(db, user.id, "REGISTER", "user", str(user.id), f"Role: {user.role}")

    token = create_access_token({"sub": str(user.id), "role": user.role})
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {"id": user.id, "full_name": user.full_name, "email": user.email, "role": user.role, "is_verified": user.is_verified},
    }


@router.post("/login")
def login(payload: schemas.UserLogin, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.email == payload.email.lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")

    token = create_access_token({"sub": str(user.id), "role": user.role})
    log_audit(db, user.id, "LOGIN", "user", str(user.id))
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {"id": user.id, "full_name": user.full_name, "email": user.email, "role": user.role, "is_verified": user.is_verified},
    }


@router.get("/me")
def me(user: models.User = Depends(get_current_user), db: Session = Depends(get_db)):
    profile_id = None
    if user.role == "patient" and user.patient_profile:
        profile_id = user.patient_profile.id
    elif user.role == "doctor" and user.doctor_profile:
        profile_id = user.doctor_profile.id
    elif user.role == "lab" and user.lab_profile:
        profile_id = user.lab_profile.id
    return {
        "id": user.id,
        "full_name": user.full_name,
        "email": user.email,
        "role": user.role,
        "is_verified": user.is_verified,
        "profile_id": profile_id,
    }
