
interface StatusIndicatorProps {
  status:
    | "healthy"
    | "degraded"
    | "unavailable";
}

const statuses = {
  healthy: {
    label: "Operational",
    color: "bg-emerald-500",
    text: "text-emerald-700",
  },
  degraded: {
    label: "Degraded",
    color: "bg-amber-500",
    text: "text-amber-700",
  },
  unavailable: {
    label: "Unavailable",
    color: "bg-red-500",
    text: "text-red-700",
  },
} as const;

export function StatusIndicator({
  status,
}: StatusIndicatorProps) {
  const config = statuses[status];

  return (
    <span
      className={`inline-flex items-center gap-2 text-xs font-medium ${config.text}`}
    >
      <span
        aria-hidden="true"
        className={`size-2 rounded-full ${config.color}`}
      />

      {config.label}
    </span>
  );
}
