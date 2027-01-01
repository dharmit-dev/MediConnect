"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Navbar from "@/components/Navbar";
import { apiFetch, saveAuth } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("rahul@mediconnect.demo");
  const [password, setPassword] = useState("Demo@123");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState("patient");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const path = mode === "login" ? "/auth/login" : "/auth/register";
      const body = mode === "login" ? { email, password } : { full_name: fullName, email, password, role };
      const data = await apiFetch(path, { method: "POST", body: JSON.stringify(body) });
      saveAuth(data.access_token, data.user);
      router.push(`/${data.user.role}`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex rounded-lg bg-slate-100 p-1 text-sm font-medium">
            <button
              type="button"
              onClick={() => setMode("login")}
              className={`flex-1 rounded-md py-2 ${mode === "login" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"}`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => setMode("register")}
              className={`flex-1 rounded-md py-2 ${mode === "register" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"}`}
            >
              Register
            </button>
          </div>

          <form onSubmit={submit} className="space-y-4">
            {mode === "register" && (
              <>
                <input
                  required
                  placeholder="Full name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="patient">Patient</option>
                  <option value="doctor">Doctor</option>
                  <option value="lab">Laboratory</option>
                </select>
              </>
            )}
            <input
              required
              type="email"
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              required
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {error && <p className="text-sm text-rose-600">{error}</p>}
            <button
              disabled={loading}
              className="w-full rounded-lg bg-sky-600 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
            >
              {loading ? "Please wait..." : mode === "login" ? "Sign in" : "Create account"}
            </button>
          </form>

          <div className="mt-6 border-t border-slate-200 pt-4 text-xs text-slate-600">
            <p className="mb-2 font-semibold text-slate-700">Quick Demo Logins (password: Demo@123)</p>
            <div className="grid grid-cols-2 gap-2">
              {[
                ["Patient", "rahul@mediconnect.demo"],
                ["Doctor", "mehta@mediconnect.demo"],
                ["Lab Admin", "priya@mediconnect.demo"],
                ["Sys Admin", "admin@mediconnect.demo"],
              ].map(([label, mail]) => (
                <button
                  key={mail}
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setEmail(mail);
                    setPassword("Demo@123");
                  }}
                  className="rounded border border-slate-200 px-2 py-1 text-left hover:bg-slate-50"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
