from typing import Optional
from pydantic import BaseModel, EmailStr


class UserRegister(BaseModel):
    full_name: str
    email: EmailStr
    password: str
    role: str = "patient"  # patient | doctor | lab
    specialization: Optional[str] = "General Physician"
    clinic_location: Optional[str] = "Anand, Gujarat"
    lab_name: Optional[str] = "MediConnect Diagnostics"
    phone: Optional[str] = ""


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class AppointmentCreate(BaseModel):
    doctor_id: int
    appointment_date: str  # YYYY-MM-DD
    time_slot: str         # e.g. 10:00 AM
    reason: Optional[str] = ""


class AppointmentStatusUpdate(BaseModel):
    status: str  # scheduled | completed | cancelled


class MedicationItem(BaseModel):
    name: str
    dosage: str
    frequency: str
    duration: str
    timing: str = "After Food"  # Before Food | After Food | Anytime


class PrescriptionCreate(BaseModel):
    patient_id: int
    appointment_id: Optional[int] = None
    medications: list[MedicationItem] | str
    instructions: Optional[str] = ""
    follow_up_date: Optional[str] = ""


class ReportExplainRequest(BaseModel):
    report_id: Optional[int] = None
    raw_text: Optional[str] = None


class ConsentToggle(BaseModel):
    grantee_user_id: int
    granted: bool


class EmergencyCardUpdate(BaseModel):
    blood_group: Optional[str] = ""
    allergies: Optional[str] = "None reported"
    emergency_contact_name: Optional[str] = ""
    emergency_contact_phone: Optional[str] = ""
    critical_notes: Optional[str] = ""


class LabOrderCreate(BaseModel):
    patient_id: int
    test_name: str
    notes: Optional[str] = ""
    lab_id: Optional[int] = None


class LabOrderStatusUpdate(BaseModel):
    status: str  # ordered | sample_collected | completed
