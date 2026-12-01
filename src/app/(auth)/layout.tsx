import { Sigil } from "@/components/brand/sigil";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 px-4 py-[max(2rem,env(safe-area-inset-top))]">
      <div className="flex flex-col items-center gap-3">
        <Sigil size={72} className="rounded-2xl" />
        <h1 className="font-heading text-2xl text-starlight">Dragon Command</h1>
      </div>
      <div className="w-full max-w-sm">{children}</div>
    </main>
  );
}
