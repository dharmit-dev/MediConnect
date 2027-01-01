import re
from pathlib import Path
from pypdf import PdfReader

DISCLAIMER = "Educational summary only — never diagnoses or prescribes."

# (display_name, regex_aliases, note, ref_min, ref_max, unit)
BIOMARKER_DEFS = [
    ("Hemoglobin", r"\bhemoglobin\b|\bhb\b", "Measures oxygen-carrying protein in red blood cells.", 12.0, 17.5, "g/dL"),
    ("HbA1c", r"\bhba1c\b", "Reflects average blood sugar levels over the past 2-3 months.", 4.0, 5.6, "%"),
    ("Fasting Glucose", r"\bfasting\s+glucose\b|\bglucose\b", "Measures blood sugar level at the time of the test.", 70.0, 100.0, "mg/dL"),
    ("Vitamin D", r"\bvitamin\s*d\b", "Essential nutrient for bone strength, mood, and immunity.", 30.0, 100.0, "ng/mL"),
    ("LDL", r"\bldl(?:\s+cholesterol)?\b", "Low-density lipoprotein cholesterol linked to plaque buildup.", 0.0, 100.0, "mg/dL"),
    ("HDL", r"\bhdl(?:\s+cholesterol)?\b", "High-density lipoprotein cholesterol that helps clear excess fat.", 40.0, 100.0, "mg/dL"),
    ("Triglycerides", r"\btriglycerides?\b", "Type of blood fat used for energy storage.", 0.0, 150.0, "mg/dL"),
    ("Cholesterol", r"\btotal\s+cholesterol\b|(?<!ldl\s)(?<!hdl\s)\bcholesterol\b", "Total amount of cholesterol (HDL, LDL, etc.) in the blood.", 120.0, 200.0, "mg/dL"),
    ("TSH", r"\btsh\b", "Thyroid-stimulating hormone; helps assess thyroid function.", 0.4, 4.0, "mIU/L"),
    ("Creatinine", r"\bcreatinine\b", "Waste product used to estimate how well kidneys filter blood.", 0.6, 1.3, "mg/dL"),
    ("WBC", r"\bwbc\b", "White blood cell count; helps indicate immune response.", 4.0, 11.0, "x10^3/uL"),
    ("Platelets", r"\bplatelets?\b", "Blood cells responsible for normal clotting.", 150.0, 450.0, "x10^3/uL"),
]


def extract_text_from_file(file_path: str) -> str:
    path = Path(file_path)
    if not path.exists():
        return ""
    if path.suffix.lower() == ".pdf":
        try:
            reader = PdfReader(str(path))
            return "\n".join((page.extract_text() or "") for page in reader.pages).strip()
        except Exception:
            return ""
    try:
        return path.read_text(encoding="utf-8", errors="ignore").strip()
    except Exception:
        return ""


def analyze_medical_report(text: str) -> dict:
    lower = (text or "").lower()
    biomarkers = []
    findings = []
    flagged = []
    glossary = []

    low_count = 0
    normal_count = 0
    high_count = 0

    for name, alias_pattern, note, ref_min, ref_max, unit in BIOMARKER_DEFS:
        pattern = rf"(?:{alias_pattern})[^0-9\n]{{0,25}}([0-9]+(?:\.[0-9]+)?)"
        match = re.search(pattern, lower)
        if not match:
            continue

        val = float(match.group(1))
        if val < ref_min:
            status = "LOW"
            low_count += 1
        elif val > ref_max:
            status = "HIGH"
            high_count += 1
        else:
            status = "NORMAL"
            normal_count += 1

        biomarker = {
            "name": name,
            "value": val,
            "unit": unit,
            "ref_min": ref_min,
            "ref_max": ref_max,
            "status": status,
            "note": note,
        }
        biomarkers.append(biomarker)
        glossary.append({"term": name, "explanation": note})

        item = {
            "parameter": name,
            "value": val,
            "unit": unit,
            "reference_range": f"{ref_min}-{ref_max} {unit}",
            "status": status.lower(),
        }
        findings.append(item)
        if status != "NORMAL":
            flagged.append(item)

    counts = {
        "total": len(biomarkers),
        "normal": normal_count,
        "low": low_count,
        "high": high_count,
    }

    if flagged:
        flag_lines = ", ".join(
            f"{f['parameter']} ({f['value']} {f['unit']} - {f['status'].upper()})" for f in flagged
        )
        summary = (
            f"The report mentions {len(biomarkers)} recognized biomarker(s). "
            f"Values outside typical adult reference ranges: {flag_lines}. "
            "Lab ranges vary by laboratory and individual context - discuss these values with your doctor."
        )
    elif biomarkers:
        summary = (
            f"The report mentions {len(biomarkers)} recognized biomarker(s), "
            "all within typical reference ranges shown in our baseline guide. "
            "Always confirm interpretation with your doctor alongside your symptoms and history."
        )
    else:
        summary = (
            "The report text was received, though no standard numeric biomarkers matched our quick parser. "
            "Paste lab values such as 'Hemoglobin: 11.2 g/dL' or upload a text-based PDF/TXT report."
        )

    questions = [
        "Which of these results are most important for my current health?",
        "Do any out-of-range values require follow-up testing or lifestyle changes?",
        "When should I schedule my next check-up or repeat lab test?",
    ]
    if flagged:
        questions.insert(
            0,
            f"My {flagged[0]['parameter']} is listed as {flagged[0]['value']} {flagged[0]['unit']} ({flagged[0]['status'].upper()}). What could explain this for me?",
        )

    return {
        "biomarkers": biomarkers,
        "counts": counts,
        "summary": summary,
        "findings": findings,
        "flagged_values": flagged,
        "glossary": glossary,
        "questions_for_doctor": questions,
        "disclaimer": DISCLAIMER,
    }
