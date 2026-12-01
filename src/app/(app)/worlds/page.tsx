import type { Metadata } from "next";
import { WorldsView } from "@/components/world/worlds-view";

export const metadata: Metadata = { title: "Worlds" };

export default function Page() {
  return <WorldsView />;
}
