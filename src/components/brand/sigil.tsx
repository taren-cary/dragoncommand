import Image from "next/image";

/** Dragon sigil logo. Static image; the animated version arrives in Phase 5. */
export function Sigil({ size = 56, className }: { size?: number; className?: string }) {
  return (
    <Image
      src="/icons/icon-192.png"
      alt="Dragon Command"
      width={size}
      height={size}
      className={className}
      priority
    />
  );
}
