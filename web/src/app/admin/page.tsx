"use client";
import { useEffect, useState } from "react";
import Navbar from "@/components/Navbar";
import { apiFetch, useAuthGuard } from "@/lib/api";

export default function AdminDashboard() {
  const { user, checking } = useAuthGuard("admin");
  const [overview, setOverview] = useState<any>(null);
  const [analytics, setAnalytics] = useState<any>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [actionFilter, setActionFilter] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadLogs = async (filter = actionFilter) => {
    const qs = filter ? `?action=${encodeURIComponent(filter)}&limit=50` : "?limit=50";
    const al = await apiFetch(`/admin/audit-logs${qs}`);
    setLogs(al);
  };

  const load = async () => {
    try {
      const [ov, al, an] = await Promise.all([
        apiFetch("/admin/overview"),
        apiFetch(`/admin/audit-logs${actionFilter ? `?action=${encodeURIComponent(actionFilter)}&limit=50` : "?limit=50"}`),
        apiFetch("/admin/analytics"),
      ]);
      setOverview(ov);
      setLogs(al);
      setAnalytics(an);
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleRefreshLogs = async () => {
    setRefreshing(true);
    setError("");
    try {
      await loadLogs(actionFilter);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (user) load();
  }, [user]);

  if (checking || !user) return null;

  const verifyUser = async (id: number) => {
    await apiFetch(`/admin/verify/${id}`, { method: "PATCH" });
    load();
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar role={user?.role} name={user?.full_name} />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-bold text-slate-900">Admin & Audit Dashboard</h1>
          {error && <span className="rounded bg-rose-50 px-3 py-1 text-sm text-rose-700">{error}</span>}
        </div>
        {overview && (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {Object.entries(overview.counts).map(([k, v]) => (
              <div key={k} className="rounded-xl border border-slate-200 bg-white p-4 text-center">
                <p className="text-2xl font-bold text-sky-700">{String(v)}</p>
                <p className="text-xs capitalize text-slate-600">{k.replace("_", " ")}</p>
              </div>
            ))}
          </div>
        )}
        {analytics && (() => {
          const maxDay = Math.max(1, ...analytics.daily_activity.map((d: any) => d.count));
          const ob = analytics.order_status_breakdown || { ordered: 0, sample_collected: 0, completed: 0 };
          const totalOrders = Math.max(1, ob.ordered + ob.sample_collected + ob.completed);
          return (
            <section className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="mb-4 text-lg font-semibold text-slate-900">Activity & Order Analytics</h2>
              <div className="grid gap-6 lg:grid-cols-3">
                <div>
                  <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    7-Day Platform Activity
                  </h3>
                  <div className="flex h-36 items-end gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 pb-2 pt-4">
                    {analytics.daily_activity.map((d: any) => (
                      <div key={d.date} className="flex flex-1 flex-col items-center justify-end gap-1">
                        <span className="text-[10px] font-semibold text-slate-700">{d.count}</span>
                        <div
                          className="w-full max-w-[28px] rounded-t bg-sky-500 transition-all"
                          style={{ height: `${Math.max((d.count / maxDay) * 84, d.count > 0 ? 6 : 2)}px` }}
                        />
                        <span className="text-[9px] text-slate-500">{d.date.slice(5)}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Lab Order Status
                  </h3>
                  <div className="space-y-3">
                    {[
                      { label: "Ordered", count: ob.ordered, bar: "bg-sky-500" },
                      { label: "Sample Collected", count: ob.sample_collected, bar: "bg-amber-500" },
                      { label: "Completed", count: ob.completed, bar: "bg-emerald-500" },
                    ].map((s) => (
                      <div key={s.label}>
                        <div className="mb-1 flex justify-between text-xs text-slate-700">
                          <span>{s.label}</span>
                          <span className="font-semibold">{s.count}</span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${s.bar}`}
                            style={{ width: `${(s.count / totalOrders) * 100}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Top 5 Audit Actions
                  </h3>
                  <div className="space-y-2 text-xs">
                    {analytics.top_actions.length === 0 && (
                      <p className="text-slate-500">No audit events recorded yet.</p>
                    )}
                    {analytics.top_actions.map((a: any) => (
                      <div key={a.action} className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-1.5">
                        <span className="truncate font-medium text-slate-800">{a.action}</span>
                        <span className="rounded bg-white px-2 py-0.5 font-semibold text-sky-700 shadow-sm">
                          {a.count}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          );
        })()}
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="mb-3 font-semibold">Users & Verification</h2>
            <div className="space-y-2 text-sm">
              {overview?.users?.map((u: any) => (
                <div key={u.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5">
                  <div>
                    <p className="font-medium">{u.full_name} ({u.role})</p>
                    <p className="text-xs text-slate-500">{u.email}</p>
                  </div>
                  {u.is_verified ? (
                    <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs text-emerald-700">Verified</span>
                  ) : (
                    <button onClick={() => verifyUser(u.id)} className="rounded bg-sky-600 px-2.5 py-1 text-xs text-white">Verify</button>
                  )}
                </div>
              ))}
            </div>
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-slate-900">Audit Log</h2>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by action"
                  value={actionFilter}
                  onChange={async (e) => {
                    const val = e.target.value;
                    setActionFilter(val);
                    try {
                      await loadLogs(val);
                    } catch (err: any) {
                      setError(err.message);
                    }
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs text-slate-700"
                >
                  <option value="">All Actions</option>
                  <option value="CONSENT_GRANTED">CONSENT_GRANTED</option>
                  <option value="CONSENT_REVOKED">CONSENT_REVOKED</option>
                  <option value="REPORT_UPLOADED">REPORT_UPLOADED</option>
                  <option value="REPORT_VIEWED">REPORT_VIEWED</option>
                  <option value="REPORT_EXPLAINED">REPORT_EXPLAINED</option>
                  <option value="PRESCRIPTION_CREATED">PRESCRIPTION_CREATED</option>
                  <option value="PRESCRIPTION_EXPORTED">PRESCRIPTION_EXPORTED</option>
                  <option value="EMERGENCY_CARD_VIEWED">EMERGENCY_CARD_VIEWED</option>
                  <option value="EMERGENCY_CARD_UPDATED">EMERGENCY_CARD_UPDATED</option>
                  <option value="EMERGENCY_CARD_ROTATED">EMERGENCY_CARD_ROTATED</option>
                  <option value="EMERGENCY_CARD_REVOKED">EMERGENCY_CARD_REVOKED</option>
                  <option value="LAB_ORDER_CREATED">LAB_ORDER_CREATED</option>
                  <option value="LAB_ORDER_UPDATED">LAB_ORDER_UPDATED</option>
                  <option value="LAB_ORDER_COMPLETED">LAB_ORDER_COMPLETED</option>
                  <option value="BOOK_APPOINTMENT">BOOK_APPOINTMENT</option>
                  <option value="VERIFY_USER">VERIFY_USER</option>
                  <option value="LOGIN">LOGIN</option>
                  <option value="REGISTER">REGISTER</option>
                </select>
                <button
                  type="button"
                  onClick={handleRefreshLogs}
                  disabled={refreshing}
                  className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  {refreshing ? "Refreshing..." : "Refresh"}
                </button>
              </div>
            </div>
            {logs.length === 0 ? (
              <p className="text-sm text-slate-500">No audit events match the selected filter.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[340px] text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="pb-2 pr-3 font-medium">Timestamp</th>
                      <th className="pb-2 pr-3 font-medium">User & Role</th>
                      <th className="pb-2 pr-3 font-medium">Action</th>
                      <th className="pb-2 font-medium">Resource</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {logs.map((l) => (
                      <tr key={l.id}>
                        <td className="whitespace-nowrap py-2 pr-3 text-slate-500">{l.created_at}</td>
                        <td className="py-2 pr-3 text-slate-800">
                          {l.actor_name} <span className="text-slate-500">({l.actor_role})</span>
                        </td>
                        <td className="py-2 pr-3">
                          <span className="inline-block rounded bg-sky-50 px-2 py-0.5 font-semibold text-sky-700">
                            {l.action}
                          </span>
                        </td>
                        <td className="py-2 text-slate-600">
                          {l.resource_type}#{l.resource_id}
                          {l.details ? ` — ${l.details}` : ""}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
