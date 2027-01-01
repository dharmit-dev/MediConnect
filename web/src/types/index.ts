export interface UserInfo {
  id: number;
  full_name: string;
  email: string;
  role: "patient" | "doctor" | "lab" | "admin";
  is_verified: boolean;
}

export interface Doctor {
  id: number;
  full_name: string;
  specialization: string;
  qualification: string;
  clinic_location: string;
  consultation_fee: number;
  available_days: string;
}

export interface TimelineEvent {
  type: "appointment" | "prescription" | "lab_report" | "followup";
  date: string;
  title: string;
  subtitle: string;
  details: string;
}

export interface Biomarker {
  name: string;
  value: number;
  unit: string;
  ref_min: number;
  ref_max: number;
  status: "LOW" | "NORMAL" | "HIGH";
  note: string;
}

export interface AIReportResult {
  biomarkers: Biomarker[];
  counts: { total: number; normal: number; low: number; high: number };
  summary: string;
  findings: { parameter: string; value: number; unit: string; reference_range: string; status: string }[];
  flagged_values: { parameter: string; value: number; unit: string; reference_range: string; status: string }[];
  glossary: { term: string; explanation: string }[];
  questions_for_doctor: string[];
  disclaimer: string;
}
