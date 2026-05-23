import Link from "next/link";

export default function Home() {
  const steps = [
    {
      number: "1",
      title: "Confirm official sources",
      description: "Describe your competitors or submit a known official page, then approve verified sources.",
    },
    {
      number: "2",
      title: "Run a scan",
      description: "RadarDesk crawls the page, normalizes the content, and stores a snapshot.",
    },
    {
      number: "3",
      title: "Detect changes",
      description: "On each subsequent scan, the diff is computed and classified by type and importance.",
    },
    {
      number: "4",
      title: "Get email alerts",
      description: "When an important change is detected, AI summarizes it and sends you an email alert.",
    },
  ];

  return (
    <div className="min-h-screen bg-white flex flex-col">
      {/* Nav */}
      <header className="border-b border-zinc-200 px-6 py-4">
        <nav className="mx-auto flex max-w-5xl items-center justify-between">
          <span className="text-lg font-semibold text-zinc-900">RadarDesk</span>
          <div className="flex items-center gap-6 text-sm text-zinc-600">
            <Link href="/dashboard" className="hover:text-zinc-900">
              Dashboard
            </Link>
            <Link href="/monitors" className="hover:text-zinc-900">
              Monitors
            </Link>
            <Link href="/reports" className="hover:text-zinc-900">
              Reports
            </Link>
            <Link href="/settings" className="hover:text-zinc-900">
              Settings
            </Link>
          </div>
        </nav>
      </header>

      {/* Hero */}
      <main className="flex-1">
        <section className="mx-auto max-w-5xl px-6 py-24 text-center">
          <span className="inline-block rounded-full border border-zinc-200 bg-zinc-50 px-4 py-1 text-xs font-medium text-zinc-600 mb-6">
            Controlled CRM pilot
          </span>
          <h1 className="text-4xl font-bold tracking-tight text-zinc-900 sm:text-5xl mb-6">
            Track important changes on
            <br />
            competitor websites.
          </h1>
          <p className="mx-auto max-w-xl text-lg text-zinc-500 mb-10">
            RadarDesk monitors approved official public pages, detects meaningful changes, summarizes them with AI, and
            sends email alerts — so you never miss a price update, product launch, or policy shift.
          </p>
          <div className="flex items-center justify-center gap-4">
            <Link
              href="/dashboard"
              className="rounded-md bg-zinc-900 px-6 py-3 text-sm font-semibold text-white hover:bg-zinc-700 transition-colors"
            >
              Get started
            </Link>
            <Link
              href="/monitors"
              className="rounded-md border border-zinc-300 px-6 py-3 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 transition-colors"
            >
              View monitors
            </Link>
          </div>
        </section>

        {/* How it works */}
        <section className="border-t border-zinc-100 bg-zinc-50 px-6 py-20">
          <div className="mx-auto max-w-5xl">
            <h2 className="text-2xl font-semibold text-zinc-900 text-center mb-12">How it works</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
              {steps.map((step) => (
                <div key={step.number} className="flex flex-col gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-900 text-white text-sm font-bold">
                    {step.number}
                  </div>
                  <h3 className="text-base font-semibold text-zinc-900">{step.title}</h3>
                  <p className="text-sm text-zinc-500 leading-relaxed">{step.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Feature bullets */}
        <section className="px-6 py-20">
          <div className="mx-auto max-w-3xl">
            <h2 className="text-2xl font-semibold text-zinc-900 text-center mb-10">
              Everything you need, nothing you don&apos;t
            </h2>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-zinc-600">
              {[
                "Approved official public-page monitoring",
                "Snapshot history with full-text diff",
                "AI-powered change summaries (Gemini or console mock)",
                "Rule-based classification: price, jobs, policy, promotion",
                "Email alerts only for important changes (configurable threshold)",
                "Scheduled runs: daily, every 6 hours, weekly, or manual",
                "Notification log with SENT/FAILED status",
                "Settings: alert email, importance threshold, default frequency",
              ].map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <span className="mt-0.5 text-emerald-500 font-bold">✓</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* CTA footer */}
        <section className="border-t border-zinc-100 bg-zinc-50 px-6 py-16 text-center">
          <h2 className="text-xl font-semibold text-zinc-900 mb-4">Ready to start monitoring?</h2>
          <p className="text-sm text-zinc-500 mb-6">
            Confirm official competitor sources and begin monitoring.
          </p>
          <Link
            href="/dashboard"
            className="rounded-md bg-zinc-900 px-6 py-3 text-sm font-semibold text-white hover:bg-zinc-700 transition-colors"
          >
            Open dashboard
          </Link>
        </section>
      </main>

      <footer className="border-t border-zinc-200 px-6 py-6 text-center text-xs text-zinc-400">
        RadarDesk — Minimal AI website change monitoring
      </footer>
    </div>
  );
}
