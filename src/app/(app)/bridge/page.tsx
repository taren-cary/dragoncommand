import type { Metadata } from "next";
import { BridgeView } from "@/components/bridge/bridge-view";

export const metadata: Metadata = { title: "Bridge" };

export default function Page() {
  return <BridgeView />;
}
