from collections import Counter
from datetime import date, timedelta
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from ..database import get_db
from .. import models
from ..security import log_audit, require_roles

router = APIRouter(prefix="/admin", tags=["Admin & Analytics"])


@router.get("/overview")
def overview(
    user: models.User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    users = db.query(models.User).all()
    return {
        "counts": {
            "patients": db.query(models.Patient).count(),
            "doctors": db.query(models.Doctor).count(),
            "labs": db.query(models.Laboratory).count(),
            "appointments": db.query(models.Appointment).count(),
            "prescriptions": db.query(models.Prescription).count(),
            "lab_reports": db.query(models.LabReport).count(),
        },
        "users": [
            {
                "id": u.id,
                "full_name": u.full_name,
                "email": u.email,
                "role": u.role,
                "is_verified": u.is_verified,
            }
            for u in users
        ],
    }


@router.patch("/verify/{user_id}")
def verify_user(
    user_id: int,
    admin: models.User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    target = db.query(models.User).filter(models.User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    target.is_verified = True
    db.commit()
    log_audit(db, admin.id, "VERIFY_USER", "user", str(target.id), target.email)
    return {"id": target.id, "is_verified": True}


@router.get("/audit-logs")
def audit_logs(
    action: str = Query(default=""),
    limit: int = Query(default=50, ge=1, le=200),
    admin: models.User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    query = db.query(models.AuditLog)
    if action.strip():
        query = query.filter(models.AuditLog.action == action.strip())
    rows = query.order_by(models.AuditLog.created_at.desc()).limit(limit).all()
    actor_ids = {r.actor_user_id for r in rows if r.actor_user_id is not None}
    users_by_id = (
        {u.id: u for u in db.query(models.User).filter(models.User.id.in_(actor_ids)).all()}
        if actor_ids
        else {}
    )
    return [
        {
            "id": r.id,
            "actor_user_id": r.actor_user_id,
            "actor_name": users_by_id[r.actor_user_id].full_name if r.actor_user_id in users_by_id else "System",
            "actor_role": users_by_id[r.actor_user_id].role if r.actor_user_id in users_by_id else "system",
            "action": r.action,
            "resource_type": r.resource_type,
            "resource_id": r.resource_id,
            "details": r.details,
            "created_at": r.created_at.strftime("%Y-%m-%d %H:%M"),
        }
        for r in rows
    ]


@router.get("/analytics")
def analytics(
    admin: models.User = Depends(require_roles("admin")),
    db: Session = Depends(get_db),
):
    today = date.today()
    days = [(today - timedelta(days=i)).isoformat() for i in range(6, -1, -1)]
    day_counts = {d: 0 for d in days}

    logs = db.query(models.AuditLog).all()
    action_counter: Counter[str] = Counter()
    for entry in logs:
        action_counter[entry.action] += 1
        if entry.created_at:
            d_str = entry.created_at.strftime("%Y-%m-%d")
            if d_str in day_counts:
                day_counts[d_str] += 1

    orders = db.query(models.LabOrder).all()
    order_breakdown = {"ordered": 0, "sample_collected": 0, "completed": 0}
    for o in orders:
        if o.status in order_breakdown:
            order_breakdown[o.status] += 1

    return {
        "daily_activity": [{"date": d, "count": day_counts[d]} for d in days],
        "order_status_breakdown": order_breakdown,
        "top_actions": [
            {"action": act, "count": cnt} for act, cnt in action_counter.most_common(5)
        ],
    }
