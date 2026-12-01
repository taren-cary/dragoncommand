"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type State =
  | { step: "loading" }
  | { step: "enroll"; factorId: string; qr: string; secret: string }
  | { step: "challenge"; factorId: string }
  | { step: "error"; message: string };

/**
 * Second factor. First visit: set up an authenticator app (QR + code).
 * Every later login: enter the 6-digit code. All app data requires this (RLS aal2).
 */
export function MfaGate() {
  const supabase = getSupabaseBrowserClient();
  const router = useRouter();
  const [state, setState] = useState<State>({ step: "loading" });
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (cancelled) return;
      if (error) return setState({ step: "error", message: error.message });

      const verified = data.totp[0];
      if (verified) return setState({ step: "challenge", factorId: verified.id });

      // Clear half-finished enrollments, then start a fresh one.
      for (const f of data.all.filter((f) => f.status === "unverified")) {
        await supabase.auth.mfa.unenroll({ factorId: f.id });
      }
      const enrolled = await supabase.auth.mfa.enroll({
        factorType: "totp",
        friendlyName: `Authenticator ${new Date().toISOString().slice(0, 10)}`,
      });
      if (cancelled) return;
      if (enrolled.error) return setState({ step: "error", message: enrolled.error.message });
      setState({
        step: "enroll",
        factorId: enrolled.data.id,
        qr: enrolled.data.totp.qr_code,
        secret: enrolled.data.totp.secret,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (state.step !== "enroll" && state.step !== "challenge") return;
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId: state.factorId,
      code: code.trim(),
    });
    if (error) {
      setError(error.message);
      setBusy(false);
      return;
    }
    router.replace("/bridge");
  }

  async function signOut() {
    await supabase.auth.signOut();
    router.replace("/login");
  }

  if (state.step === "loading") {
    return <p className="text-center text-dust">Checking two-factor…</p>;
  }

  if (state.step === "error") {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Two-factor problem</CardTitle>
          <CardDescription className="text-siege">{state.message}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" className="w-full" onClick={signOut}>
            Back to log in
          </Button>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{state.step === "enroll" ? "Set up two-factor" : "Enter your code"}</CardTitle>
        <CardDescription>
          {state.step === "enroll"
            ? "Scan this with an authenticator app (1Password, Google Authenticator, Authy), then enter the 6-digit code."
            : "Open your authenticator app and enter the 6-digit code."}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {state.step === "enroll" && (
          <div className="flex flex-col items-center gap-3">
            {/* QR arrives as an SVG data URI from Supabase; white tile keeps it scannable. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={state.qr}
              alt="Authenticator QR code"
              width={192}
              height={192}
              className="rounded-lg bg-starlight p-2"
            />
            <p className="text-center text-xs text-dust">
              Can&apos;t scan? Enter this key:
              <span className="mt-1 block break-all font-mono text-sm text-starlight select-all">
                {state.secret}
              </span>
            </p>
          </div>
        )}

        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="code">6-digit code</Label>
            <Input
              id="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              maxLength={6}
              required
              autoFocus
              className="text-center font-mono text-lg tracking-[0.4em]"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-siege">
              {error}
            </p>
          )}
          <Button type="submit" size="lg" disabled={busy || code.length !== 6}>
            {busy ? "Checking…" : "Verify"}
          </Button>
          <Button type="button" variant="ghost" onClick={signOut}>
            Log out
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
