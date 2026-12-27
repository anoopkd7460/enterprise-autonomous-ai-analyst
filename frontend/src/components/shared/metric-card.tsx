
import type { LucideIcon } from "lucide-react";

interface MetricCardProps {
  label: string;
  value: string | number;
  description: string;
  icon: LucideIcon;
  tone?: "default" | "success" | "warning" | "danger";
}

const tones = {
  default: "bg-secondary text-primary",
  success: "bg-emerald-50 text-emerald-700",
  warning: "bg-amber-50 text-amber-700",
  danger: "bg-red-50 text-red-700",
} as const;

export function MetricCard({
  label,
  value,
  description,
  icon: Icon,
  tone = "default",
}: MetricCardProps) {
  return (
    <article className="editorial-card interactive-surface flex min-w-0 flex-col gap-2 p-4">

      <div className="flex items-center justify-between gap-3">

        <p className="text-xs font-medium text-muted-foreground">
          {label}
        </p>

        <div
          className={`flex size-8 shrink-0 items-center justify-center rounded-xl ${tones[tone]}`}
        >
          <Icon
            className="size-4"
            aria-hidden="true"
          />
        </div>

      </div>

      <div>
        <p className="font-heading break-words text-xl font-semibold capitalize tracking-tight">
          {value}
        </p>

        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          {description}
        </p>
      </div>

    </article>
  );
}
