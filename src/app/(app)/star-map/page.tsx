import type { Metadata } from "next";
import { StarMap } from "@/components/star-map/star-map";

export const metadata: Metadata = { title: "Star Map" };

export default function Page() {
  return <StarMap />;
}
