import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      className={cn("size-9 shrink-0", className)}
      role="img"
      aria-label="CorteFP"
    >
      <defs>
        <linearGradient id="cortefp-brand" x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2563eb" />
          <stop offset="0.55" stopColor="#0ea5e9" />
          <stop offset="1" stopColor="#06b6d4" />
        </linearGradient>
        <linearGradient id="cortefp-shine" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#ffffff" stopOpacity="0.38" />
          <stop offset="0.5" stopColor="#ffffff" stopOpacity="0.04" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="38" height="38" rx="12.5" fill="url(#cortefp-brand)" />
      <rect x="1" y="1" width="38" height="38" rx="12.5" fill="url(#cortefp-shine)" />
      <rect x="1" y="1" width="38" height="38" rx="12.5" fill="none" stroke="#ffffff" strokeOpacity="0.32" />
      <rect x="11" y="16.5" width="4" height="6.2" rx="2" fill="#ffffff" fillOpacity="0.92" />
      <rect x="18" y="12.8" width="4" height="9.9" rx="2" fill="#ffffff" fillOpacity="0.92" />
      <rect x="25" y="9" width="4" height="13.7" rx="2" fill="#ffffff" fillOpacity="0.96" />
      <path d="M8.8 25.8h22.4" stroke="#ffffff" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

export function BrandWordmark({ className }: { className?: string }) {
  return (
    <span
      translate="no"
      className={cn("text-[17px] font-bold tracking-[-0.035em] text-foreground", className)}
    >
      Corte<span className="text-[var(--accent-strong)]">FP</span>
    </span>
  );
}
