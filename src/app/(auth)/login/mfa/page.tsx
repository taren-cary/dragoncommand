import type { Metadata } from "next";
import { MfaGate } from "@/components/auth/mfa-gate";

export const metadata: Metadata = { title: "Two-factor" };

export default function MfaPage() {
  return <MfaGate />;
}
