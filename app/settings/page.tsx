import Link from "next/link";

import { SettingsPanel } from "@/components/settings/SettingsPanel";

export const metadata = { title: "Settings — RadarDesk" };

export default function SettingsPage() {
  return (
    <div className="min-h-screen bg-zinc-50">
      <header className="border-b border-zinc-200 bg-white px-6 py-4">
        <nav className="mx-auto flex max-w-5xl items-center justify-between">
          <Link href="/" className="text-lg font-semibold text-zinc-900">
            RadarDesk
          </Link>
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
            <Link href="/settings" className="font-medium text-zinc-900">
              Settings
            </Link>
          </div>
        </nav>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10">
        <Link
          href="/dashboard"
          className="mb-6 inline-flex h-9 items-center border border-zinc-300 bg-white px-3 text-sm font-medium text-zinc-700 hover:border-teal-500 hover:text-teal-800"
        >
          Back to dashboard
        </Link>
        <h1 className="text-2xl font-semibold text-zinc-900 mb-2">Settings</h1>
        <p className="text-sm text-zinc-500 mb-8">
          Configure alert preferences for your RadarDesk account.
        </p>
        <SettingsPanel />
      </main>
    </div>
  );
}
