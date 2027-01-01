"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { clearAuth } from "@/lib/api";

export default function Navbar({ role, name }: { role?: string; name?: string }) {
  const router = useRouter();
  const handleLogout = () => {
    clearAuth();
    router.push("/login");
  };

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3">
        <Link href="/" className="flex items-center gap-2 font-bold text-slate-900">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-600 text-white">M</span>
          <span>MediConnect</span>
        </Link>
        <div className="flex items-center gap-3 text-sm">
          {name && (
            <span className="max-w-[170px] truncate rounded-full bg-slate-100 px-3 py-1 text-slate-700 sm:max-w-none">
              {name} ({role})
            </span>
          )}
          {role ? (
            <button
              onClick={handleLogout}
              className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
            >
              Sign out
            </button>
          ) : (
            <Link
              href="/login"
              className="rounded-lg bg-sky-600 px-4 py-1.5 font-medium text-white hover:bg-sky-700"
            >
              Sign in
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
