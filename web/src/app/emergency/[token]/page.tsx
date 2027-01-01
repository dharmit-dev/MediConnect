"use client";
import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

interface EmergencyMedication {
  name: string;
  dosage?: string;
  frequency?: string;
  duration?: string;
  timing?: string;
}

interface PublicEmergencyCard {
  patient_name: string;
  blood_group: string;
  allergies: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  critical_notes: string;
  active_medications: EmergencyMedication[];
  updated_at: string;
}

export default function PublicEmergencyPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token;
  const [card, setCard] = useState<PublicEmergencyCard | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    fetch(`${API_URL}/emergency/${encodeURIComponent(token)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("not found");
        return res.json();
      })
      .then((data: PublicEmergencyCard) => {
        if (!cancelled) {
          setCard(data);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setNotFound(true);
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <p className="text-sm font-medium text-slate-600">Loading emergency card...</p>
      </div>
    );
  }

  if (notFound || !card) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-100 text-lg font-bold text-rose-700">
            !
          </div>
          <h1 className="mt-4 text-xl font-bold text-slate-900">Emergency Card Unavailable</h1>
          <p className="mt-2 text-sm text-slate-600">
            This emergency QR link is invalid or has been revoked by the patient.
          </p>
          <Link
            href="/"
            className="mt-5 inline-block rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700"
          >
            Go to MediConnect
          </Link>
        </div>
      </div>
    );
  }

  const telHref = card.emergency_contact_phone
    ? `tel:${card.emergency_contact_phone.replace(/[^+\d]/g, "")}`
    : "";

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6">
      <div className="mx-auto max-w-lg space-y-4">
        <header className="rounded-2xl bg-rose-600 p-5 text-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-rose-100">
                MediConnect Emergency Card
              </p>
              <h1 className="mt-1 text-2xl font-bold">{card.patient_name}</h1>
            </div>
            <div className="rounded-xl bg-white px-3.5 py-2 text-center text-rose-700 shadow-sm">
              <p className="text-[10px] font-semibold uppercase text-slate-500">Blood Group</p>
              <p className="text-xl font-extrabold leading-tight">{card.blood_group || "N/A"}</p>
            </div>
          </div>
        </header>

        <section className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-amber-800">Allergies</p>
          <p className="mt-1 text-base font-semibold text-slate-900">
            {card.allergies || "None reported"}
          </p>
        </section>

        {(card.emergency_contact_name || card.emergency_contact_phone) && (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Emergency Contact</p>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-slate-900">{card.emergency_contact_name || "Contact"}</p>
                {card.emergency_contact_phone && (
                  <p className="text-sm text-slate-600">{card.emergency_contact_phone}</p>
                )}
              </div>
              {telHref && (
                <a
                  href={telHref}
                  className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-emerald-700"
                >
                  Call Now
                </a>
              )}
            </div>
          </section>
        )}

        <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Active Medications</p>
          {card.active_medications && card.active_medications.length > 0 ? (
            <ul className="mt-2 space-y-2">
              {card.active_medications.map((m, i) => (
                <li key={`${m.name}-${i}`} className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-sm">
                  <p className="font-semibold text-slate-900">
                    {m.name} {m.dosage ? `— ${m.dosage}` : ""}
                  </p>
                  {(m.frequency || m.duration || m.timing) && (
                    <p className="text-xs text-slate-600">
                      {[m.frequency, m.duration, m.timing].filter(Boolean).join(" · ")}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm text-slate-500">No active medications listed.</p>
          )}
        </section>

        {card.critical_notes && (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Critical Notes</p>
            <p className="mt-1 text-sm leading-relaxed text-slate-800">{card.critical_notes}</p>
          </section>
        )}

        <footer className="pb-4 text-center text-xs text-slate-500">
          {card.updated_at ? <p>Last updated: {card.updated_at}</p> : null}
          <p className="mt-1">Read-only emergency summary · No private login or lab records exposed.</p>
        </footer>
      </div>
    </div>
  );
}
