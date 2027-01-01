import Link from "next/link";
import Navbar from "@/components/Navbar";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-slate-50">
      <Navbar />
      <main className="mx-auto max-w-6xl px-4 py-16">
        <div className="max-w-3xl">
          <span className="inline-block rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-700">
            PRJ_CE_6_2027_40 · CHARUSAT / DEPSTAR
          </span>
          <h1 className="mt-4 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl">
            One patient. One connected healthcare journey.
          </h1>
          <p className="mt-4 text-lg text-slate-600">
            MediConnect unites Patients, Doctors, and Diagnostic Laboratories with conflict-free booking,
            digital prescriptions, a unified health timeline, and an AI Medical Report Explainer.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/login"
              className="rounded-xl bg-sky-600 px-6 py-3 font-semibold text-white hover:bg-sky-700"
            >
              Open Portal
            </Link>
            <a
              href="http://localhost:8000/docs"
              target="_blank"
              className="rounded-xl border border-slate-300 bg-white px-6 py-3 font-semibold text-slate-700 hover:bg-slate-50"
            >
              API Swagger Docs
            </a>
          </div>
        </div>

        <div className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { title: "Patient Portal", desc: "Find doctors, book appointments, view prescriptions & health timeline.", href: "/patient" },
            { title: "Doctor Portal", desc: "Review appointments, issue digital prescriptions & schedule follow-ups.", href: "/doctor" },
            { title: "Lab Portal", desc: "Upload diagnostic PDFs securely linked to the right patient.", href: "/lab" },
            { title: "Admin Dashboard", desc: "Verify providers, track platform stats & inspect audit logs.", href: "/admin" },
          ].map((card) => (
            <Link
              key={card.title}
              href={card.href}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-sky-300"
            >
              <h2 className="font-semibold text-slate-900">{card.title}</h2>
              <p className="mt-2 text-sm text-slate-600">{card.desc}</p>
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}
