"use client";
import { useEffect, useState } from "react";
import Navbar from "@/components/Navbar";
import { apiFetch, useAuthGuard } from "@/lib/api";

export default function LabDashboard() {
  const { user, checking } = useAuthGuard("lab");
  const [patients, setPatients] = useState<any[]>([]);
  const [reports, setReports] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [patientId, setPatientId] = useState("");
  const [testName, setTestName] = useState("");
  const [orderId, setOrderId] = useState<number | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [msg, setMsg] = useState("");

  const load = async () => {
    try {
      const [pts, rpts, ords] = await Promise.all([
        apiFetch("/patients"),
        apiFetch("/lab-reports"),
        apiFetch("/lab-orders"),
      ]);
      setPatients(pts);
      setReports(rpts);
      setOrders(ords);
      if (pts[0] && !patientId) setPatientId(String(pts[0].id));
    } catch (e: any) {
      setMsg(e.message);
    }
  };

  useEffect(() => {
    if (user) load();
  }, [user]);

  if (checking || !user) return null;

  const markSampleCollected = async (id: number) => {
    try {
      await apiFetch(`/lab-orders/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "sample_collected" }),
      });
      setMsg(`Order #${id} marked as Sample Collected.`);
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const prefillOrder = (order: any) => {
    setPatientId(String(order.patient_id));
    setTestName(order.test_name);
    setOrderId(order.id);
    setMsg(`Upload form pre-filled for Order #${order.id} (${order.test_name}).`);
  };

  const upload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    const form = new FormData();
    form.append("patient_id", patientId);
    form.append("test_name", testName);
    if (orderId) form.append("order_id", String(orderId));
    form.append("file", file);
    try {
      await apiFetch("/lab-reports/upload", { method: "POST", body: form });
      setTestName("");
      setOrderId(null);
      setFile(null);
      setMsg(orderId ? "Report uploaded and lab order completed." : "Lab report uploaded and analyzed by AI.");
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar role={user?.role} name={user?.full_name} />
      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold text-slate-900">Laboratory Portal</h1>
          {msg && <span className="rounded bg-sky-50 px-3 py-1 text-sm text-sky-700">{msg}</span>}
        </div>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="mb-3 text-lg font-semibold text-slate-900">Pending Test Orders</h2>
          <div className="space-y-3">
            {orders.length === 0 && <p className="text-sm text-slate-500">No lab orders in queue.</p>}
            {orders.map((o) => {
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
                <div key={o.id} className="rounded-xl border border-slate-200 p-3.5 text-sm">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-slate-900">
                          Order #{o.id}: {o.test_name}
                        </p>
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${badgeCls}`}>
                          {badgeLabel}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-600">
                        Patient: {o.patient_name} · Ordered by {o.doctor_name} · {o.created_at}
                      </p>
                      {o.notes && <p className="mt-1 text-xs text-slate-500">{o.notes}</p>}
                    </div>
                    {o.status !== "completed" && (
                      <div className="flex flex-wrap gap-2">
                        {o.status === "ordered" && (
                          <button
                            type="button"
                            onClick={() => markSampleCollected(o.id)}
                            className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                          >
                            Mark Sample Collected
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => prefillOrder(o)}
                          className="rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-700"
                        >
                          Fulfill / Upload Report
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <form onSubmit={upload} className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Upload Diagnostic Report (PDF or TXT)</h2>
            {orderId && (
              <span className="flex items-center gap-2 rounded-full bg-sky-50 px-3 py-0.5 text-xs font-medium text-sky-700">
                Fulfilling Order #{orderId}
                <button type="button" onClick={() => setOrderId(null)} className="font-bold hover:text-sky-900">
                  ×
                </button>
              </span>
            )}
          </div>
          <select value={patientId} onChange={(e) => setPatientId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
            {patients.map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
          </select>
          <input required placeholder="Test name (e.g., Complete Blood Count)" value={testName} onChange={(e) => setTestName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input required type="file" accept=".pdf,.txt" onChange={(e) => setFile(e.target.files?.[0] || null)} className="block text-sm" />
          <button disabled={!patientId} className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Upload & Share Securely</button>
        </form>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="mb-3 font-semibold">Uploaded Reports</h2>
          <div className="space-y-2">
            {reports.length === 0 && <p className="text-sm text-slate-500">No reports uploaded yet.</p>}
            {reports.map((r) => (
              <div key={r.id} className="rounded-lg border border-slate-200 p-3 text-sm">
                <p className="font-medium">{r.test_name}</p>
                <p className="text-xs text-slate-600">{r.created_at} · {r.ai_summary}</p>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}
