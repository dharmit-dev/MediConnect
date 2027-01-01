import json
import secrets
from sqlalchemy.orm import Session
from . import models
from .security import hash_password
from .ai_service import analyze_medical_report


def seed_if_empty(db: Session):
    if db.query(models.User).count() > 0:
        return

    pwd = hash_password("Demo@123")

    patient_user = models.User(full_name="Rahul Patel", email="rahul@mediconnect.demo", password_hash=pwd, role="patient", is_verified=True)
    doctor_user = models.User(full_name="Dr. Ananya Mehta", email="mehta@mediconnect.demo", password_hash=pwd, role="doctor", is_verified=True)
    doctor_user2 = models.User(full_name="Dr. Rohan Shah", email="shah@mediconnect.demo", password_hash=pwd, role="doctor", is_verified=True)
    lab_user = models.User(full_name="Priya Desai", email="priya@mediconnect.demo", password_hash=pwd, role="lab", is_verified=True)
    admin_user = models.User(full_name="MediConnect Admin", email="admin@mediconnect.demo", password_hash=pwd, role="admin", is_verified=True)

    db.add_all([patient_user, doctor_user, doctor_user2, lab_user, admin_user])
    db.flush()

    patient = models.Patient(user_id=patient_user.id, phone="+91-9876543210", date_of_birth="1999-05-14", blood_group="B+", allergies="Penicillin")
    doctor1 = models.Doctor(user_id=doctor_user.id, specialization="General Physician", qualification="MBBS, MD (Internal Medicine)", clinic_location="Anand Health Clinic", consultation_fee=600, available_days="Mon-Sat")
    doctor2 = models.Doctor(user_id=doctor_user2.id, specialization="Cardiologist", qualification="MBBS, MD, DM (Cardiology)", clinic_location="CHARUSAT Heart Care", consultation_fee=900, available_days="Tue-Fri")
    lab = models.Laboratory(user_id=lab_user.id, lab_name="Apex Diagnostic Lab", address="Station Road, Anand", accreditation_id="NABL-GJ-1042")

    db.add_all([patient, doctor1, doctor2, lab])
    db.flush()

    appt = models.Appointment(
        patient_id=patient.id,
        doctor_id=doctor1.id,
        appointment_date="2027-01-05",
        time_slot="10:30 AM",
        reason="Routine annual check-up & fatigue review",
        status="scheduled",
    )
    db.add(appt)
    db.flush()

    rx = models.Prescription(
        patient_id=patient.id,
        doctor_id=doctor1.id,
        appointment_id=appt.id,
        medications=json.dumps([
            {
                "name": "Vitamin D3",
                "dosage": "60,000 IU",
                "frequency": "Once weekly",
                "duration": "6 weeks",
                "timing": "After Food",
            },
            {
                "name": "Iron + Folic Acid",
                "dosage": "1 tablet",
                "frequency": "Once daily",
                "duration": "6 weeks",
                "timing": "After Food",
            },
        ]),
        instructions="Stay hydrated, take morning sunlight for 15 minutes, repeat CBC after 6 weeks.",
        follow_up_date="2027-02-15",
    )
    db.add(rx)

    sample_text = (
        "Apex Diagnostic Lab - Comprehensive Health Panel (SYNTHETIC)\n"
        "Hemoglobin: 11.2 g/dL\n"
        "HbA1c: 5.9 %\n"
        "Glucose: 108 mg/dL\n"
        "Cholesterol: 185 mg/dL\n"
        "Vitamin D: 18 ng/mL\n"
        "TSH: 2.1 mIU/L\n"
        "Platelets: 245 x10^3/uL\n"
    )
    ai_res = analyze_medical_report(sample_text)
    report = models.LabReport(
        patient_id=patient.id,
        lab_id=lab.id,
        test_name="Comprehensive Blood Panel (Synthetic Demo)",
        file_path="synthetic_demo_panel.txt",
        extracted_text=sample_text,
        ai_summary=ai_res["summary"],
        status="uploaded",
    )
    db.add(report)

    followup = models.Followup(
        patient_id=patient.id,
        doctor_id=doctor1.id,
        due_date="2027-02-15",
        notes="Repeat CBC and Vitamin D check after supplementation.",
        status="upcoming",
    )
    notif = models.Notification(
        user_id=patient_user.id,
        title="New Lab Report Available",
        message="Apex Diagnostic Lab uploaded your Comprehensive Blood Panel. Open AI Explainer for a simple summary.",
    )
    audit = models.AuditLog(
        actor_user_id=lab_user.id,
        action="REPORT_UPLOADED",
        resource_type="lab_report",
        resource_id="1",
        details="Initial synthetic demo report uploaded.",
    )
    consent_doc = models.ConsentLog(
        patient_id=patient.id,
        granted_to_user_id=doctor_user.id,
        purpose="Clinical care & lab report access",
        granted=True,
    )
    consent_lab = models.ConsentLog(
        patient_id=patient.id,
        granted_to_user_id=lab_user.id,
        purpose="Diagnostic lab reporting",
        granted=True,
    )
    emergency_card = models.EmergencyCard(
        patient_id=patient.id,
        token=secrets.token_urlsafe(24),
        is_active=True,
        blood_group=patient.blood_group or "B+",
        allergies="Penicillin (mild rash)",
        emergency_contact_name="Meera Patel (Mother)",
        emergency_contact_phone="+91-9876501234",
        critical_notes="Mild Vitamin D deficiency; carry inhaler only if advised during seasonal dust exposure.",
    )
    lab_order = models.LabOrder(
        patient_id=patient.id,
        doctor_id=doctor1.id,
        lab_id=lab.id,
        test_name="Lipid Panel & Fasting Glucose",
        notes="10-12 hours fasting required before morning sample collection.",
        status="ordered",
    )
    db.add_all([followup, notif, audit, consent_doc, consent_lab, emergency_card, lab_order])
    db.commit()
