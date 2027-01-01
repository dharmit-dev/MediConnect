"use client";
import { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import Navbar from "@/components/Navbar";
import { apiFetch, downloadWithAuth, useAuthGuard } from "@/lib/api";
import type { AIReportResult, Doctor, TimelineEvent } from "@/types";

export default function PatientDashboard() {
  const { user, checking } = useAuthGuard("patient");
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [specialties, setSpecialties] = useState<string[]>([]);
  const [docSearch, setDocSearch] = useState("");
  const [docSpecialty, setDocSpecialty] = useState("");
  const [reminders, setReminders] = useState<any[]>([]);
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [trends, setTrends] = useState<any[]>([]);
  const [selectedTrend, setSelectedTrend] = useState("");
  const [labOrders, setLabOrders] = useState<any[]>([]);
  const [prescriptions, setPrescriptions] = useState<any[]>([]);
  const [downloadingRxId, setDownloadingRxId] = useState<number | null>(null);
  const [consents, setConsents] = useState<any[]>([]);
  const [consentMsg, setConsentMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [emergencyCard, setEmergencyCard] = useState<any>(null);
  const [cardForm, setCardForm] = useState({
    blood_group: "",
    allergies: "",
    emergency_contact_name: "",
    emergency_contact_phone: "",
    critical_notes: "",
  });
  const [cardMsg, setCardMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [cardBusy, setCardBusy] = useState(false);
  const [aiResult, setAiResult] = useState<AIReportResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [rawText, setRawText] = useState("Hemoglobin: 11.2 g/dL\nHbA1c: 5.9 %\nVitamin D: 18 ng/mL");
  const [message, setMessage] = useState("");
  const [bookDate, setBookDate] = useState("2027-01-10");
  const [bookSlot, setBookSlot] = useState("11:00 AM");

  const fetchDoctors = async (q = docSearch, spec = docSpecialty) => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (spec.trim()) params.set("specialization", spec.trim());
    const qs = params.toString();
    const docs = await apiFetch<Doctor[]>(`/doctors${qs ? `?${qs}` : ""}`);
    setDoctors(docs);
    return docs;
  };

  const loadAll = async () => {
    try {
      const [docs, tl, rpts, cons, rxs, ecard, rems, ords, tr] = await Promise.all([
        fetchDoctors("", ""),
        apiFetch("/patients/timeline"),
        apiFetch("/lab-reports"),
        apiFetch("/consents"),
        apiFetch("/prescriptions"),
        apiFetch("/emergency-card/me"),
        apiFetch("/patients/reminders"),
        apiFetch("/lab-orders"),
        apiFetch("/patients/biomarker-trends"),
      ]);
      setSpecialties(Array.from(new Set(docs.map((d) => d.specialization))).sort());
      setTimeline(tl);
      setReports(rpts);
      setConsents(cons);
      setPrescriptions(rxs);
      setReminders(rems);
      setLabOrders(ords);
      setTrends(tr);
      if (tr[0] && !selectedTrend) setSelectedTrend(tr[0].name);
      setEmergencyCard(ecard);
      setCardForm({
        blood_group: ecard.blood_group || "",
        allergies: ecard.allergies || "",
        emergency_contact_name: ecard.emergency_contact_name || "",
        emergency_contact_phone: ecard.emergency_contact_phone || "",
        critical_notes: ecard.critical_notes || "",
      });
    } catch (e: any) {
      setMessage(e.message);
    }
  };

  useEffect(() => {
    if (user) loadAll();
  }, [user]);

  if (checking || !user) return null;

  const bookAppointment = async (doctorId: number) => {
    try {
      await apiFetch("/appointments", {
        method: "POST",
        body: JSON.stringify({ doctor_id: doctorId, appointment_date: bookDate, time_slot: bookSlot, reason: "Consultation" }),
      });
      setMessage("Appointment booked successfully.");
      loadAll();
    } catch (e: any) {
      setMessage(e.message);
    }
  };

  const toggleConsent = async (granteeUserId: number, nextGranted: boolean, name: string) => {
    setTogglingId(granteeUserId);
    setConsentMsg(null);
    try {
      const updated = await apiFetch("/consents/toggle", {
        method: "POST",
        body: JSON.stringify({ grantee_user_id: granteeUserId, granted: nextGranted }),
      });
      setConsents((prev) =>
        prev.map((c) => (c.grantee_user_id === granteeUserId ? { ...c, ...updated } : c))
      );
      setConsentMsg({
        text: `${nextGranted ? "Access granted to" : "Access revoked for"} ${name}.`,
        ok: true,
      });
    } catch (e: any) {
      setConsentMsg({ text: e.message || "Failed to update consent.", ok: false });
    } finally {
      setTogglingId(null);
    }
  };

  const handleDownloadRxPdf = async (rxId: number) => {
    setDownloadingRxId(rxId);
    try {
      await downloadWithAuth(`/prescriptions/${rxId}/pdf`, `MediConnect_Rx_${rxId}.pdf`);
    } catch (e: any) {
      setMessage(e.message);
    } finally {
      setDownloadingRxId(null);
    }
  };

  const emergencyUrl =
    emergencyCard && typeof window !== "undefined"
      ? `${window.location.origin}/emergency/${emergencyCard.token}`
      : "";

  const saveEmergencyCard = async (e: React.FormEvent) => {
    e.preventDefault();
    setCardBusy(true);
    setCardMsg(null);
    try {
      const updated = await apiFetch("/emergency-card/me", {
        method: "PUT",
        body: JSON.stringify(cardForm),
      });
      setEmergencyCard(updated);
      setCardMsg({ text: "Emergency card saved.", ok: true });
    } catch (err: any) {
      setCardMsg({ text: err.message || "Failed to save card.", ok: false });
    } finally {
      setCardBusy(false);
    }
  };

  const regenerateEmergencyCard = async () => {
    setCardBusy(true);
    setCardMsg(null);
    try {
      const updated = await apiFetch("/emergency-card/regenerate", { method: "POST" });
      setEmergencyCard(updated);
      setCardMsg({ text: "New QR link generated and activated.", ok: true });
    } catch (err: any) {
      setCardMsg({ text: err.message || "Failed to regenerate QR.", ok: false });
    } finally {
      setCardBusy(false);
    }
  };

  const revokeEmergencyCard = async () => {
    setCardBusy(true);
    setCardMsg(null);
    try {
      const updated = await apiFetch("/emergency-card/revoke", { method: "POST" });
      setEmergencyCard(updated);
      setCardMsg({ text: "Emergency QR link revoked.", ok: true });
    } catch (err: any) {
      setCardMsg({ text: err.message || "Failed to revoke link.", ok: false });
    } finally {
      setCardBusy(false);
    }
  };

  const copyEmergencyLink = async () => {
    if (!emergencyUrl) return;
    try {
      await navigator.clipboard.writeText(emergencyUrl);
      setCardMsg({ text: "Emergency link copied.", ok: true });
    } catch {
      setCardMsg({ text: "Could not copy link automatically.", ok: false });
    }
  };

  const getGaugePercent = (value: number, min: number, max: number) => {
    const span = Math.max(max - min, 1);
    let pct: number;
    if (value < min) {
      pct = 25 - ((min - value) / (span * 0.5)) * 23;
    } else if (value > max) {
      pct = 75 + ((value - max) / (span * 0.5)) * 23;
    } else {
      pct = 25 + ((value - min) / span) * 50;
    }
    return Math.min(98, Math.max(2, pct));
  };

  const runAI = async (reportId?: number) => {
    setAiLoading(true);
    setMessage("");
    try {
      const endpoint = reportId ? "/ai/explain-report" : "/ai/explain-text";
      const res = await apiFetch<AIReportResult>(endpoint, {
        method: "POST",
        body: JSON.stringify(reportId ? { report_id: reportId } : { raw_text: rawText }),
      });
      setAiResult(res);
    } catch (e: any) {
      setMessage(e.message);
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar role={user?.role} name={user?.full_name} />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold text-slate-900">Patient Portal</h1>
          {message && <span className="rounded-lg bg-sky-50 px-3 py-1.5 text-sm text-sky-700">{message}</span>}
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-slate-900">Upcoming Reminders</h2>
          <div className="mt-3 space-y-2.5">
            {reminders.length === 0 && (
              <p className="text-sm text-slate-500">You have no upcoming follow-ups or appointments.</p>
            )}
            {reminders.map((rem) => {
              const badgeCls =
                rem.status === "overdue"
                  ? "bg-rose-100 text-rose-700"
                  : rem.status === "today"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-sky-100 text-sky-700";
              const badgeText =
                rem.status === "overdue"
                  ? "Overdue"
                  : rem.status === "today"
                  ? "Today"
                  : `In ${rem.days_remaining} day${rem.days_remaining === 1 ? "" : "s"}`;
              return (
                <div
                  key={rem.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">{rem.title}</p>
                    <p className="text-xs text-slate-600">
                      {rem.doctor_name}
                      {rem.clinic ? ` · ${rem.clinic}` : ""} · Due {rem.due_date}
                    </p>
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeCls}`}>
                    {badgeText}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold text-slate-900">Book an Appointment</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              <input
                type="text"
                placeholder="Search doctor or clinic..."
                value={docSearch}
                onChange={(e) => {
                  const val = e.target.value;
                  setDocSearch(val);
                  fetchDoctors(val, docSpecialty).catch((err) => setMessage(err.message));
                }}
                className="min-w-[160px] flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
              <select
                aria-label="Filter by specialization"
                value={docSpecialty}
                onChange={(e) => {
                  const val = e.target.value;
                  setDocSpecialty(val);
                  fetchDoctors(docSearch, val).catch((err) => setMessage(err.message));
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                <option value="">All Specialties</option>
                {specialties.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <input type="date" value={bookDate} onChange={(e) => setBookDate(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm" />
              <select value={bookSlot} onChange={(e) => setBookSlot(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm">
                <option>09:30 AM</option>
                <option>10:30 AM</option>
                <option>11:00 AM</option>
                <option>04:00 PM</option>
              </select>
            </div>
            <div className="mt-4 space-y-3">
              {doctors.length === 0 && (
                <p className="text-sm text-slate-500">No doctors match your search criteria.</p>
              )}
              {doctors.map((doc) => (
                <div key={doc.id} className="flex items-center justify-between rounded-xl border border-slate-200 p-3">
                  <div>
                    <p className="font-medium text-slate-900">{doc.full_name}</p>
                    <p className="text-xs text-slate-600">{doc.specialization} · {doc.clinic_location} · ₹{doc.consultation_fee}</p>
                  </div>
                  <button onClick={() => bookAppointment(doc.id)} className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700">
                    Book
                  </button>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold text-slate-900">AI Medical Report Explainer</h2>
            <p className="mt-1 text-xs text-slate-500">Educational summary only — never diagnoses or prescribes.</p>
            <textarea
              rows={4}
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              className="mt-3 w-full rounded-lg border border-slate-300 p-2.5 text-sm"
            />
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                disabled={aiLoading}
                onClick={() => runAI()}
                className="rounded-lg bg-sky-600 px-4 py-1.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
              >
                {aiLoading ? "Analyzing..." : "Explain Text"}
              </button>
              {reports.map((r) => (
                <button
                  key={r.id}
                  disabled={aiLoading}
                  onClick={() => runAI(r.id)}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Analyze: {r.test_name}
                </button>
              ))}
            </div>
            {aiResult && (
              <div className="mt-4 space-y-3 rounded-xl bg-slate-50 p-3 text-sm">
                {aiResult.counts && (
                  <div className="flex flex-wrap gap-2 text-xs font-semibold">
                    <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-slate-700">
                      Total: {aiResult.counts.total}
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-emerald-700">
                      Normal: {aiResult.counts.normal}
                    </span>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-800">
                      Low: {aiResult.counts.low}
                    </span>
                    <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-rose-700">
                      High: {aiResult.counts.high}
                    </span>
                  </div>
                )}

                {aiResult.biomarkers && aiResult.biomarkers.length > 0 && (
                  <div className="space-y-2.5">
                    {aiResult.biomarkers.map((b) => {
                      const pct = getGaugePercent(b.value, b.ref_min, b.ref_max);
                      const badgeCls =
                        b.status === "LOW"
                          ? "bg-amber-100 text-amber-800"
                          : b.status === "HIGH"
                          ? "bg-rose-100 text-rose-700"
                          : "bg-emerald-100 text-emerald-700";
                      const markerCls =
                        b.status === "LOW"
                          ? "bg-amber-600"
                          : b.status === "HIGH"
                          ? "bg-rose-600"
                          : "bg-emerald-600";
                      return (
                        <div key={b.name} className="rounded-lg border border-slate-200 bg-white p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900">{b.name}</span>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-medium text-slate-800">
                                {b.value} {b.unit}
                              </span>
                              <span className={`rounded px-2 py-0.5 text-[10px] font-bold ${badgeCls}`}>
                                {b.status}
                              </span>
                            </div>
                          </div>
                          <div className="relative mt-2.5 flex h-2.5 w-full overflow-visible rounded-full">
                            <div className="h-full w-1/4 rounded-l-full bg-amber-200" />
                            <div className="h-full w-2/4 bg-emerald-200" />
                            <div className="h-full w-1/4 rounded-r-full bg-rose-200" />
                            <span
                              className={`absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow ${markerCls}`}
                              style={{ left: `${pct}%` }}
                            />
                          </div>
                          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[11px] text-slate-500">
                            <span>Normal: {b.ref_min}–{b.ref_max} {b.unit}</span>
                          </div>
                          <p className="mt-1 text-xs text-slate-600">{b.note}</p>
                        </div>
                      );
                    })}
                  </div>
                )}

                <p className="text-xs leading-relaxed text-slate-800">{aiResult.summary}</p>
                <ul className="list-disc pl-5 text-xs text-slate-700">
                  {aiResult.questions_for_doctor.map((q) => <li key={q}>{q}</li>)}
                </ul>
                <p className="text-[11px] text-slate-500">{aiResult.disclaimer}</p>
              </div>
            )}
          </section>
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Biomarker Trends</h2>
              <p className="text-xs text-slate-500">Track how your lab values change across uploaded reports.</p>
            </div>
            {trends.length > 0 && (
              <select
                aria-label="Select biomarker trend"
                value={selectedTrend}
                onChange={(e) => setSelectedTrend(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                {trends.map((t) => (
                  <option key={t.name} value={t.name}>
                    {t.name} ({t.points.length})
                  </option>
                ))}
              </select>
            )}
          </div>
          {(() => {
            const active = trends.find((t) => t.name === selectedTrend) || trends[0];
            if (!active) {
              return <p className="mt-3 text-sm text-slate-500">No numeric biomarker data available yet.</p>;
            }
            const pts = active.points || [];
            const values = pts.map((p: any) => Number(p.value));
            const rawMin = Math.min(active.ref_min, ...values);
            const rawMax = Math.max(active.ref_max, ...values);
            const pad = Math.max((rawMax - rawMin) * 0.15, 1);
            const yMin = rawMin - pad;
            const yMax = rawMax + pad;
            const W = 560;
            const H = 200;
            const pL = 48;
            const pR = 24;
            const pT = 22;
            const pB = 34;
            const plotW = W - pL - pR;
            const plotH = H - pT - pB;
            const toX = (i: number) => (pts.length === 1 ? pL + plotW / 2 : pL + (i / (pts.length - 1)) * plotW);
            const toY = (v: number) => pT + (1 - (v - yMin) / Math.max(yMax - yMin, 1)) * plotH;
            const bandTop = toY(active.ref_max);
            const bandHeight = Math.max(toY(active.ref_min) - bandTop, 2);
            const linePath = pts.map((p: any, i: number) => `${toX(i)},${toY(Number(p.value))}`).join(" ");
            return (
              <div className="mt-4">
                <div className="overflow-x-auto">
                  <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full min-w-[300px] max-w-full rounded-xl border border-slate-100 bg-slate-50">
                    <rect x={pL} y={bandTop} width={plotW} height={bandHeight} fill="#d1fae5" opacity="0.7" />
                    <line x1={pL} x2={W - pR} y1={bandTop} y2={bandTop} stroke="#10b981" strokeDasharray="4 3" strokeWidth="1" />
                    <line x1={pL} x2={W - pR} y1={toY(active.ref_min)} y2={toY(active.ref_min)} stroke="#10b981" strokeDasharray="4 3" strokeWidth="1" />
                    <text x={pL - 6} y={bandTop + 4} textAnchor="end" fontSize="10" fill="#047857">
                      {active.ref_max}
                    </text>
                    <text x={pL - 6} y={toY(active.ref_min) + 4} textAnchor="end" fontSize="10" fill="#047857">
                      {active.ref_min}
                    </text>
                    {pts.length > 1 && (
                      <polyline fill="none" stroke="#0284c7" strokeWidth="2.5" points={linePath} />
                    )}
                    {pts.map((p: any, i: number) => {
                      const cx = toX(i);
                      const cy = toY(Number(p.value));
                      const fill =
                        p.status === "LOW" ? "#d97706" : p.status === "HIGH" ? "#e11d48" : "#059669";
                      const labelY = p.status === "LOW" ? cy + 16 : cy - 10;
                      return (
                        <g key={`${p.report_id}-${i}`}>
                          <circle cx={cx} cy={cy} r="5.5" fill={fill} stroke="#ffffff" strokeWidth="2" />
                          <text
                            x={cx}
                            y={labelY}
                            textAnchor="middle"
                            fontSize="10"
                            fontWeight="600"
                            fill="#0f172a"
                            stroke="#ffffff"
                            strokeWidth="3"
                            paintOrder="stroke"
                          >
                            {p.value}
                          </text>
                          <text x={cx} y={H - 12} textAnchor="middle" fontSize="9.5" fill="#64748b">
                            {p.date}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    Normal range: {active.ref_min}–{active.ref_max} {active.unit} (shaded green)
                  </span>
                  {pts.length === 1 && (
                    <span className="text-sky-700">1 reading recorded — upload another report to plot a trend line.</span>
                  )}
                </div>
              </div>
            );
          })()}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-slate-900">Lab Test Orders</h2>
          <div className="mt-3 space-y-2.5">
            {labOrders.length === 0 && (
              <p className="text-sm text-slate-500">No lab tests ordered yet.</p>
            )}
            {labOrders.map((o) => {
              const badgeCls =
                o.status === "completed"
                  ? "bg-emerald-100 text-emerald-700"
                  : o.status === "sample_collected"
                  ? "bg-amber-100 text-amber-800"
                  : "bg-sky-100 text-sky-700";
              const badgeLabel =
                o.status === "completed"
                  ? "Completed"
                  : o.status === "sample_collected"
                  ? "Sample Collected"
                  : "Ordered";
              return (
                <div
                  key={o.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">{o.test_name}</p>
                    <p className="text-xs text-slate-600">
                      Ordered by {o.doctor_name} · {o.lab_name} · {o.created_at}
                    </p>
                    {o.notes && <p className="mt-0.5 text-xs text-slate-500">{o.notes}</p>}
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeCls}`}>
                    {badgeLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-slate-900">My Prescriptions</h2>
          <div className="mt-4 space-y-3">
            {prescriptions.length === 0 && <p className="text-sm text-slate-500">No prescriptions received yet.</p>}
            {prescriptions.map((rx) => (
              <div key={rx.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">
                      Rx #{rx.id} — {rx.doctor_name}
                    </p>
                    <p className="text-xs text-slate-500">
                      Date: {rx.created_at} · Follow-up: {rx.follow_up_date || "Not set"}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={downloadingRxId === rx.id}
                    onClick={() => handleDownloadRxPdf(rx.id)}
                    className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                  >
                    {downloadingRxId === rx.id ? "Downloading..." : "Download PDF"}
                  </button>
                </div>
                {Array.isArray(rx.medications) && rx.medications.length > 0 ? (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full min-w-[420px] text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="pb-1.5 pr-3 font-medium">Medicine</th>
                          <th className="pb-1.5 pr-3 font-medium">Dosage</th>
                          <th className="pb-1.5 pr-3 font-medium">Frequency</th>
                          <th className="pb-1.5 pr-3 font-medium">Duration</th>
                          <th className="pb-1.5 font-medium">Timing</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        {rx.medications.map((m: any, i: number) => (
                          <tr key={i}>
                            <td className="py-1.5 pr-3 font-medium text-slate-900">{m.name}</td>
                            <td className="py-1.5 pr-3">{m.dosage || "-"}</td>
                            <td className="py-1.5 pr-3">{m.frequency || "-"}</td>
                            <td className="py-1.5 pr-3">{m.duration || "-"}</td>
                            <td className="py-1.5">{m.timing || "-"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-slate-700">{rx.medications_summary}</p>
                )}
                {rx.instructions && <p className="mt-2 text-xs text-slate-600">Advice: {rx.instructions}</p>}
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Emergency QR Health Card</h2>
              <p className="text-xs text-slate-500">
                Share only vital emergency details via a revocable QR link — no login required for responders.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {emergencyCard && (
                <span
                  className={`rounded px-2.5 py-0.5 text-xs font-semibold ${
                    emergencyCard.is_active
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-rose-100 text-rose-700"
                  }`}
                >
                  {emergencyCard.is_active ? "Active" : "Revoked"}
                </span>
              )}
              {cardMsg && (
                <span
                  className={`rounded-lg px-3 py-1 text-xs font-medium ${
                    cardMsg.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                  }`}
                >
                  {cardMsg.text}
                </span>
              )}
            </div>
          </div>

          <div className="mt-4 grid gap-5 lg:grid-cols-[1fr_auto]">
            <form onSubmit={saveEmergencyCard} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Blood Group</label>
                  <input
                    placeholder="e.g., B+"
                    value={cardForm.blood_group}
                    onChange={(e) => setCardForm((p) => ({ ...p, blood_group: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Allergies</label>
                  <input
                    placeholder="e.g., Penicillin, Peanuts"
                    value={cardForm.allergies}
                    onChange={(e) => setCardForm((p) => ({ ...p, allergies: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Emergency Contact Name</label>
                  <input
                    placeholder="Full name & relation"
                    value={cardForm.emergency_contact_name}
                    onChange={(e) => setCardForm((p) => ({ ...p, emergency_contact_name: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Emergency Contact Phone</label>
                  <input
                    placeholder="+91-9876543210"
                    value={cardForm.emergency_contact_phone}
                    onChange={(e) => setCardForm((p) => ({ ...p, emergency_contact_phone: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Critical Notes</label>
                <textarea
                  rows={2}
                  placeholder="Conditions, implants, or urgent notes..."
                  value={cardForm.critical_notes}
                  onChange={(e) => setCardForm((p) => ({ ...p, critical_notes: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 p-2.5 text-sm"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="submit"
                  disabled={cardBusy}
                  className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                >
                  Save Card
                </button>
                <button
                  type="button"
                  disabled={cardBusy || !emergencyUrl}
                  onClick={copyEmergencyLink}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Copy Link
                </button>
                {emergencyUrl && (
                  <a
                    href={emergencyUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Open Preview
                  </a>
                )}
                <button
                  type="button"
                  disabled={cardBusy}
                  onClick={regenerateEmergencyCard}
                  className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-100 disabled:opacity-50"
                >
                  Regenerate QR
                </button>
                <button
                  type="button"
                  disabled={cardBusy || !emergencyCard?.is_active}
                  onClick={revokeEmergencyCard}
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                >
                  Revoke Link
                </button>
              </div>
            </form>

            {emergencyCard && emergencyUrl && (
              <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-50 p-4 text-center">
                <div className={emergencyCard.is_active ? "rounded-lg bg-white p-2.5 shadow-sm" : "rounded-lg bg-white p-2.5 opacity-35 shadow-sm"}>
                  <QRCodeSVG value={emergencyUrl} size={140} />
                </div>
                <p className="mt-2 text-[11px] font-medium text-slate-600">
                  {emergencyCard.is_active ? "Scan in an emergency" : "Link revoked — regenerate to enable"}
                </p>
                {emergencyCard.updated_at && (
                  <p className="mt-0.5 text-[10px] text-slate-400">Updated {emergencyCard.updated_at}</p>
                )}
              </div>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Privacy & Access Consent</h2>
              <p className="text-xs text-slate-500">Control which verified doctors and labs can view or analyze your reports.</p>
            </div>
            {consentMsg && (
              <span
                className={`rounded-lg px-3 py-1 text-xs font-medium ${
                  consentMsg.ok ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"
                }`}
              >
                {consentMsg.text}
              </span>
            )}
          </div>
          <div className="mt-4 space-y-3">
            {consents.length === 0 && <p className="text-sm text-slate-500">No verified providers found.</p>}
            {consents.map((c) => (
              <div key={c.grantee_user_id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium text-slate-900">{c.full_name}</p>
                    <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium capitalize text-slate-600">{c.role}</span>
                    <span
                      className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                        c.granted ? "bg-emerald-100 text-emerald-700" : "bg-rose-100 text-rose-700"
                      }`}
                    >
                      {c.granted ? "Active" : "Revoked"}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {c.subtitle ? `${c.subtitle} · ` : ""}
                    {c.updated_at ? `Updated ${c.updated_at}` : "Not set yet"}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={togglingId === c.grantee_user_id}
                  onClick={() => toggleConsent(c.grantee_user_id, !c.granted, c.full_name)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                    c.granted
                      ? "border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                      : "bg-sky-600 text-white hover:bg-sky-700"
                  }`}
                >
                  {togglingId === c.grantee_user_id
                    ? "Saving..."
                    : c.granted
                    ? "Revoke Access"
                    : "Grant Access"}
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-slate-900">Unified Patient Health Timeline</h2>
          <div className="mt-4 space-y-3">
            {timeline.length === 0 && <p className="text-sm text-slate-500">No health events recorded yet.</p>}
            {timeline.map((ev, i) => (
              <div key={`${ev.type}-${ev.date}-${i}`} className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-semibold uppercase text-sky-700">{ev.type.replace("_", " ")}</span>
                  <span>{ev.date}</span>
                </div>
                <p className="mt-1 font-medium text-slate-900">{ev.title}</p>
                <p className="text-xs text-slate-600">{ev.subtitle}</p>
                <p className="mt-1 text-sm text-slate-700">{ev.details}</p>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
