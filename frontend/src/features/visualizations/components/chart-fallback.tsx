import {
  ChartNoAxesCombined,
  Info,
} from "lucide-react";

import type {
  ChartAdaptationResult,
} from "@/types/chart";

type ChartFallbackResult = Exclude<
  ChartAdaptationResult,
  { status: "ready" }
>;

interface ChartFallbackProps {
  result: ChartFallbackResult;
}

const titles = {
  empty: "No visualization available",
  unsupported: "Visualization not supported",
  invalid: "Visualization unavailable",
} as const;

export function ChartFallback({
  result,
}: ChartFallbackProps) {
  return (
    <section
      role="status"
      aria-label="Visualization status"
      className="flex items-start gap-4 rounded-xl border bg-muted/30 p-5"
    >
      <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-primary">
        {result.status === "empty" ? (
          <ChartNoAxesCombined
            aria-hidden="true"
            className="size-5"
          />
        ) : (
          <Info
            aria-hidden="true"
            className="size-5"
          />
        )}
      </div>

      <div className="min-w-0 space-y-2">
        <h3 className="font-heading text-sm font-semibold">
          {titles[result.status]}
        </h3>

        <p className="break-words text-xs leading-5 text-muted-foreground">
          {result.message}
        </p>

        {result.status !== "empty" && (
          <p className="text-xs leading-5 text-muted-foreground">
            Your available analysis results remain accessible.
          </p>
        )}
      </div>
    </section>
  );
}
