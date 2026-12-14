import type { CcaaMetadata } from "@/data/ccaa-metadata";
import { cn } from "@/lib/utils";

export function CommunitySilhouette({
  meta,
  className,
  variant = "gradient",
}: {
  meta: CcaaMetadata;
  className?: string;
  variant?: "gradient" | "mono";
}) {
  const gradId = `silueta-${meta.id}-${variant}`;
  return (
    <svg
      viewBox={meta.silueta.viewBox}
      className={cn("h-auto w-full", className)}
      aria-hidden="true"
      focusable="false"
    >
      {variant === "gradient" && (
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={meta.color} stopOpacity="0.95" />
            <stop offset="100%" stopColor={meta.colorSecundario} stopOpacity="0.82" />
          </linearGradient>
        </defs>
      )}
      <path
        d={meta.silueta.path}
        fill={variant === "gradient" ? `url(#${gradId})` : "currentColor"}
        stroke={variant === "gradient" ? "rgba(255,255,255,0.5)" : "currentColor"}
        strokeWidth={variant === "gradient" ? 1.1 : 0.6}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
