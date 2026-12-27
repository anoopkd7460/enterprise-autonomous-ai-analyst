
import type {
  ColumnProfile,
} from "@/types/dataset";

interface ColumnProfilesProps {
  columns: ColumnProfile[];
}

const categoryLabels = {
  numeric: "Numeric",
  categorical: "Categorical",
  boolean: "Boolean",
  datetime: "Date / time",
};

export function ColumnProfiles({
  columns,
}: ColumnProfilesProps) {

  return (
    <section className="min-w-0 space-y-4">

      <div>

        <h3 className="font-heading text-lg font-semibold">
          Column profiles
        </h3>

        <p className="mt-2 text-xs text-muted-foreground">
          Explore data types, unique values
          and missing observations.
        </p>

      </div>

      <div
        tabIndex={0}
        role="region"
        aria-label="Scrollable column profiles"
        className="overflow-x-auto rounded-xl border"
      >

        <table
          aria-label="Column profiles"
          className="w-full min-w-max text-left text-xs"
        >

          <thead className="bg-secondary text-secondary-foreground">

            <tr>

              {[
                "Column",
                "Data category",
                "Valid values",
                "Missing",
                "Unique values",
                "Completeness",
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

            {columns.map((column) => {

              const completeness =
                100 - column.missing_percentage;

              return (

                <tr
                  key={column.name}
                  className="border-t even:bg-background"
                >

                  <th
                    scope="row"
                    className="max-w-64 break-words px-4 py-3 font-semibold"
                  >
                    {column.name}
                  </th>

                  <td className="px-4 py-3">

                    <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-secondary-foreground">
                      {categoryLabels[
                        column.category
                      ]}
                    </span>

                  </td>

                  <td className="px-4 py-3 tabular-nums">
                    {column.non_null_count.toLocaleString("en-IN")}
                  </td>

                  <td className="px-4 py-3 tabular-nums">
                    {column.missing_count.toLocaleString("en-IN")}
                  </td>

                  <td className="px-4 py-3 tabular-nums">
                    {column.unique_count.toLocaleString("en-IN")}
                  </td>

                  <td className="min-w-40 px-4 py-3">

                    <div className="flex items-center gap-2">

                      <div
                        role="progressbar"
                        aria-label={`${column.name} completeness`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={completeness}
                        className="h-2 flex-1 overflow-hidden rounded-full bg-muted"
                      >

                        <div
                          className="h-full rounded-full bg-primary"
                          style={{
                            width: `${completeness}%`,
                          }}
                        />

                      </div>

                      <span className="tabular-nums">
                        {completeness.toFixed(1)}%
                      </span>

                    </div>

                  </td>

                </tr>

              );

            })}

          </tbody>

        </table>

      </div>

    </section>
  );
}
