
import type {
  DatasetCell,
  DatasetProfileResponse,
} from "@/types/dataset";

interface DatasetPreviewProps {
  profile: DatasetProfileResponse;
}

function formatCell(
  value: DatasetCell,
): string {

  if (value === null) {
    return "Missing";
  }

  if (typeof value === "boolean") {
    return value ? "True" : "False";
  }

  return String(value);
}

export function DatasetPreview({
  profile,
}: DatasetPreviewProps) {

  const preview = profile.preview;

  return (
    <section className="min-w-0 space-y-4">

      <div>

        <h3 className="font-heading text-lg font-semibold">
          Dataset preview
        </h3>

        <p className="mt-2 text-xs text-muted-foreground">
          Showing {preview.preview_rows} of{" "}
          {profile.summary.rows.toLocaleString("en-IN")} rows.
          {preview.truncated
            ? " Preview is limited to the first 20 records."
            : ""}
        </p>

      </div>

      <div
        tabIndex={0}
        role="region"
        aria-label="Scrollable dataset preview"
        className="overflow-x-auto rounded-xl border"
      >

        <table
          aria-label="Dataset records"
          className="w-full min-w-max border-collapse text-left text-xs"
        >

          <thead className="bg-secondary text-secondary-foreground">

            <tr>

              <th
                scope="col"
                className="px-4 py-3 font-semibold"
              >
                Row
              </th>

              {preview.columns.map(
                (column) => (

                  <th
                    key={column}
                    scope="col"
                    className="max-w-64 whitespace-normal break-words px-4 py-3 font-semibold"
                  >
                    {column}
                  </th>

                ),
              )}

            </tr>

          </thead>

          <tbody>

            {preview.records.map(
              (row, rowIndex) => (

                <tr
                  key={rowIndex}
                  className="border-t even:bg-background"
                >

                  <th
                    scope="row"
                    className="px-4 py-3 font-normal text-muted-foreground"
                  >
                    {rowIndex + 1}
                  </th>

                  {row.map(
                    (cell, index) => (

                      <td
                        key={index}
                        className={[
                          "max-w-64 whitespace-normal break-words px-4 py-3",
                          cell === null
                            ? "italic text-muted-foreground"
                            : "",
                        ].join(" ")}
                      >
                        {formatCell(cell)}
                      </td>

                    ),
                  )}

                </tr>

              ),
            )}

          </tbody>

        </table>

      </div>

      <p className="text-xs leading-5 text-muted-foreground">
        Missing and non-finite numeric preview values
        are displayed as Missing. Long text values
        may be shortened.
      </p>

    </section>
  );
}
