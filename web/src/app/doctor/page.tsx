"use client";
import { useEffect, useState } from "react";
import Navbar from "@/components/Navbar";
import { apiFetch, downloadWithAuth, useAuthGuard } from "@/lib/api";

interface MedRow {
  name: string;
  dosage: string;
  frequency: string;
  duration: string;
  timing: "Before Food" | "After Food" | "Anytime";
}

const emptyMed = (): MedRow => ({
  name: "",
  dosage: "",
  frequency: "",
  duration: "",
  timing: "After Food",
});

export default function DoctorDashboard() {
  const { user, checking } = useAuthGuard("doctor");
  const [appointments, setAppointments] = useState<any[]>([]);
  const [patients, setPatients] = useState<any[]>([]);
  const [prescriptions, setPrescriptions] = useState<any[]>([]);
  const [labOrders, setLabOrders] = useState<any[]>([]);
  const [orderPatientId, setOrderPatientId] = useState("");
  const [orderTestName, setOrderTestName] = useState("");
  const [orderNotes, setOrderNotes] = useState("");
  const [orderBusy, setOrderBusy] = useState(false);
  const [patientId, setPatientId] = useState("");
  const [medRows, setMedRows] = useState<MedRow[]>([emptyMed()]);
  const [instructions, setInstructions] = useState("");
  const [followUp, setFollowUp] = useState("2027-02-20");
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [msg, setMsg] = useState("");

  const load = async () => {
    try {
      const [appts, pts, rxs, orders] = await Promise.all([
        apiFetch("/appointments"),
        apiFetch("/patients"),
        apiFetch("/prescriptions"),
        apiFetch("/lab-orders"),
      ]);
      setAppointments(appts);
      setPatients(pts);
      setPrescriptions(rxs);
      setLabOrders(orders);
      if (pts[0] && !patientId) setPatientId(String(pts[0].id));
      if (pts[0] && !orderPatientId) setOrderPatientId(String(pts[0].id));
    } catch (e: any) {
      setMsg(e.message);
    }
  };

  useEffect(() => {
    if (user) load();
  }, [user]);

  if (checking || !user) return null;

  const updateRow = (idx: number, field: keyof MedRow, value: string) => {
    setMedRows((prev) => prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row)));
  };

  const addRow = () => setMedRows((prev) => [...prev, emptyMed()]);
  const removeRow = (idx: number) => {
    setMedRows((prev) => (prev.length === 1 ? prev : prev.filter((_, i) => i !== idx)));
  };

  const issueRx = async (e: React.FormEvent) => {
    e.preventDefault();
    const validMeds = medRows.filter((m) => m.name.trim());
    if (validMeds.length === 0) {
      setMsg("Please add at least one medicine.");
      return;
    }
    try {
      await apiFetch("/prescriptions", {
        method: "POST",
        body: JSON.stringify({
          patient_id: Number(patientId),
          medications: validMeds,
          instructions,
          follow_up_date: followUp,
        }),
      });
      setMedRows([emptyMed()]);
      setInstructions("");
      setMsg("Digital prescription issued.");
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const submitLabOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orderPatientId || !orderTestName.trim()) return;
    setOrderBusy(true);
    try {
      await apiFetch("/lab-orders", {
        method: "POST",
        body: JSON.stringify({
          patient_id: Number(orderPatientId),
          test_name: orderTestName.trim(),
          notes: orderNotes.trim(),
        }),
      });
      setOrderTestName("");
      setOrderNotes("");
      setMsg("Lab test order sent.");
      load();
    } catch (err: any) {
      setMsg(err.message);
    } finally {
      setOrderBusy(false);
    }
  };

  const handleDownloadPdf = async (rxId: number) => {
    setDownloadingId(rxId);
    try {
      await downloadWithAuth(`/prescriptions/${rxId}/pdf`, `MediConnect_Rx_${rxId}.pdf`);
    } catch (err: any) {
      setMsg(err.message);
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar role={user?.role} name={user?.full_name} />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold text-slate-900">Doctor Portal</h1>
          {msg && <span className="rounded bg-sky-50 px-3 py-1 text-sm text-sky-700">{msg}</span>}
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold text-slate-900">Scheduled Appointments</h2>
            <div className="mt-3 space-y-2">
              {appointments.length === 0 && <p className="text-sm text-slate-500">No appointments scheduled.</p>}
              {appointments.map((a) => (
                <div key={a.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                  <p className="font-medium">{a.patient_name} — {a.appointment_date} ({a.time_slot})</p>
                  <p className="text-xs text-slate-600">{a.reason} · Status: {a.status}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-lg font-semibold text-slate-900">Structured Prescription Builder</h2>
            <form onSubmit={issueRx} className="mt-3 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Patient</label>
                <select
                  value={patientId}
                  onChange={(e) => setPatientId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name} ({p.email})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-600">Medications</span>
                  <button
                    type="button"
                    onClick={addRow}
                    className="rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 hover:bg-sky-100"
                  >
                    + Add Medicine
                  </button>
                </div>

                {medRows.map((row, idx) => (
                  <div key={idx} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="flex items-center gap-2">
                      <input
                        required
                        placeholder="Medicine Name"
                        value={row.name}
                        onChange={(e) => updateRow(idx, "name", e.target.value)}
                        className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                      />
                      {medRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeRow(idx)}
                          className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        placeholder="Dosage (e.g., 500 mg)"
                        value={row.dosage}
                        onChange={(e) => updateRow(idx, "dosage", e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <input
                        placeholder="Frequency (e.g., Twice daily)"
                        value={row.frequency}
                        onChange={(e) => updateRow(idx, "frequency", e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <input
                        placeholder="Duration (e.g., 5 days)"
                        value={row.duration}
                        onChange={(e) => updateRow(idx, "duration", e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                      <select
                        value={row.timing}
                        onChange={(e) => updateRow(idx, "timing", e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      >
                        <option value="Before Food">Before Food</option>
                        <option value="After Food">After Food</option>
                        <option value="Anytime">Anytime</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>

              <input
                placeholder="Advice / Notes (optional)"
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Follow-up Date</label>
                <input
                  type="date"
                  value={followUp}
                  onChange={(e) => setFollowUp(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                disabled={!patientId}
                className="w-full rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50 sm:w-auto"
              >
                Send Prescription
              </button>
            </form>
          </section>
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-slate-900">Order Lab Test</h2>
          <div className="mt-3 grid gap-6 lg:grid-cols-2">
            <form onSubmit={submitLabOrder} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Patient</label>
                <select
                  value={orderPatientId}
                  onChange={(e) => setOrderPatientId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name} ({p.email})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Test Name</label>
                <input
                  required
                  placeholder="e.g., Complete Blood Count"
                  value={orderTestName}
                  onChange={(e) => setOrderTestName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {["Complete Blood Count", "Lipid Panel", "HbA1c", "Vitamin D"].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setOrderTestName(preset)}
                      className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-sky-50 hover:text-sky-700"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
              <input
                placeholder="Notes for lab (optional, e.g., 12-hour fasting)"
                value={orderNotes}
                onChange={(e) => setOrderNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                disabled={orderBusy || !orderPatientId}
                className="w-full rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50 sm:w-auto"
              >
                {orderBusy ? "Sending..." : "Send Lab Order"}
              </button>
            </form>

            <div>
              <h3 className="text-sm font-semibold text-slate-800">Recent Lab Orders</h3>
              <div className="mt-2 space-y-2">
                {labOrders.length === 0 && (
                  <p className="text-sm text-slate-500">No lab orders placed yet.</p>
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
                    <div key={o.id} className="rounded-xl border border-slate-200 p-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-medium text-slate-900">{o.test_name}</p>
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${badgeCls}`}>
                          {badgeLabel}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {o.patient_name} · Ordered {o.created_at}
                      </p>
                      {o.notes && <p className="mt-1 text-xs text-slate-500">{o.notes}</p>}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="text-lg font-semibold text-slate-900">Recently Issued Prescriptions</h2>
          <div className="mt-4 space-y-3">
            {prescriptions.length === 0 && <p className="text-sm text-slate-500">No prescriptions issued yet.</p>}
            {prescriptions.map((rx) => (
              <div key={rx.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold text-slate-900">
                      Rx #{rx.id} — {rx.patient_name}
                    </p>
                    <p className="text-xs text-slate-500">
                      Issued {rx.created_at} · Follow-up: {rx.follow_up_date || "Not set"}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={downloadingId === rx.id}
                    onClick={() => handleDownloadPdf(rx.id)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    {downloadingId === rx.id ? "Downloading..." : "Download PDF"}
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
      </main>
    </div>
  );
}
