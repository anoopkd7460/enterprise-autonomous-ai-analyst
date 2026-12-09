
import type {
  NumericColumnSummary,
} from "@/types/dataset";

interface NumericStatisticsProps {
  statistics: NumericColumnSummary[];
}

const formatter =
  new Intl.NumberFormat(
    "en-IN",
    {
      maximumFractionDigits: 6,
    },
  );

function formatNumber(
  value: number | null,
): string {

  return value === null
    ? "—"
    : formatter.format(value);
}

export function NumericStatistics({
  statistics,
}: NumericStatisticsProps) {

  return (
    <section className="min-w-0 space-y-4">

      <div>

        <h3 className="font-heading text-lg font-semibold">
          Numeric statistics
        </h3>

        <p className="mt-2 text-xs text-muted-foreground">
          Descriptive statistics for valid,
          finite numeric observations.
        </p>

      </div>

      {statistics.length === 0 ? (

        <p className="rounded-xl border bg-background p-6 text-sm text-muted-foreground">
          No numeric columns were identified.
        </p>

      ) : (

        <div
          tabIndex={0}
          role="region"
          aria-label="Scrollable numeric statistics"
          className="overflow-x-auto rounded-xl border"
        >

          <table
            aria-label="Numeric statistics"
            className="w-full min-w-max text-left text-xs"
          >

            <thead className="bg-secondary text-secondary-foreground">

              <tr>

                {[
                  "Column",
                  "Count",
                  "Mean",
                  "Median",
                  "Std. deviation",
                  "Minimum",
                  "Q1",
                  "Q3",
                  "Maximum",
                ].map((heading) => (

                  <th
                    key={heading}
                    scope="col"
                    className="px-4 py-3 font-semibold"
                  >
                    {heading}
                  </th>

                ))}

              </tr>

            </thead>

            <tbody>

              {statistics.map((item) => (

                <tr
                  key={item.column}
                  className="border-t even:bg-background"
                >

                  <th
                    scope="row"
                    className="max-w-64 break-words px-4 py-3 font-semibold"
                  >
                    {item.column}
                  </th>

                  {[
                    item.count,
                    item.mean,
                    item.median,
                    item.standard_deviation,
                    item.minimum,
                    item.q1,
                    item.q3,
                    item.maximum,
                  ].map((value, index) => (

                    <td
                      key={index}
                      className="whitespace-nowrap px-4 py-3 tabular-nums"
                    >
                      {formatNumber(value)}
                    </td>

                  ))}

                </tr>

              ))}

            </tbody>

          </table>

        </div>

      )}

      <p className="text-xs leading-5 text-muted-foreground">
        Q1 and Q3 represent the 25th and
        75th percentiles. Undefined statistics
        are represented by a dash.
      </p>

    </section>
  );
}
