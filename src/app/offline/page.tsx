import type { Metadata } from "next";

export const metadata: Metadata = { title: "Offline" };

export default function OfflinePage() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 px-4 text-center">
      <h1 className="font-heading text-xl text-starlight">No signal</h1>
      <p className="max-w-xs text-sm text-dust">
        You&apos;re offline. Dragon Command will reconnect as soon as you have a connection.
      </p>
    </main>
  );
}
