import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-md border px-2 py-[3px] text-[11px] font-semibold leading-[1.25] whitespace-nowrap transition-colors [&>svg]:pointer-events-none [&>svg]:size-3",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        outline: "border-border bg-card/60 text-foreground",
        soft: "border-border/70 bg-muted text-muted-foreground",
        success: "border-[var(--success-border)] bg-[var(--success-bg)] text-[var(--success)]",
        warning: "border-[var(--warning-border)] bg-[var(--warning-bg)] text-[var(--warning)]",
        danger: "border-[var(--danger-border)] bg-[var(--danger-bg)] text-[var(--danger)]",
        accent:
          "border-transparent bg-[color-mix(in_srgb,var(--accent-strong)_12%,transparent)] text-[color-mix(in_srgb,var(--accent-strong)_88%,var(--foreground))]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Badge({
  className,
  variant,
  asChild = false,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & { asChild?: boolean }) {
  const Comp = asChild ? Slot : "span";
  return (
    <Comp data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
