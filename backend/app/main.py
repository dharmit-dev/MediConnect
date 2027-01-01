from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .config import settings
from .database import Base, SessionLocal, engine
from .seed_data import seed_if_empty
from .routers import (
    admin,
    ai_assistant,
    appointments,
    auth,
    consents,
    doctors,
    emergency,
    lab_orders,
    lab_reports,
    notifications,
    patients,
    prescriptions,
)

app = FastAPI(title=settings.PROJECT_NAME, version=settings.VERSION)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup():
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_if_empty(db)
    finally:
        db.close()


@app.get("/health", tags=["Health"])
def health_check():
    return {"status": "ok", "service": "MediConnect API", "version": settings.VERSION}


app.include_router(auth.router)
app.include_router(doctors.router)
app.include_router(patients.router)
app.include_router(appointments.router)
app.include_router(prescriptions.router)
app.include_router(lab_reports.router)
app.include_router(lab_orders.router)
app.include_router(ai_assistant.router)
app.include_router(notifications.router)
app.include_router(consents.router)
app.include_router(emergency.router)
app.include_router(admin.router)
