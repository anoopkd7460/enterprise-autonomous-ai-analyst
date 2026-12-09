// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  DatasetWorkspace,
} from "@/features/datasets/dataset-workspace";

import {
  uploadDatasetForProfiling,
} from "@/services/dataset-service";

import {
  ApiError,
} from "@/services/api-client";

import type {
  DatasetProfileResponse,
} from "@/types/dataset";

vi.mock(
  "@/services/dataset-service",
  () => ({
    uploadDatasetForProfiling: vi.fn(),
  }),
);

const response: DatasetProfileResponse = {
  filename: "sales.csv",

  file_size_bytes: 100,

  summary: {
    rows: 3,
    columns: 2,
    numeric_columns: 1,
    categorical_columns: 1,
    missing_values: 1,
    missing_percentage: 16.67,
    duplicate_rows: 0,
    completely_empty_columns: 0,
  },

  column_profiles: [
    {
      name: "region",
      dtype: "str",
      category: "categorical",
      non_null_count: 3,
      missing_count: 0,
      missing_percentage: 0,
      unique_count: 2,
    },
    {
      name: "revenue",
      dtype: "float64",
      category: "numeric",
      non_null_count: 2,
      missing_count: 1,
      missing_percentage: 33.33,
      unique_count: 2,
    },
  ],

  numeric_summary: [
    {
      column: "revenue",
      count: 2,
      mean: 150,
      median: 150,
      standard_deviation: 70.710678,
      minimum: 100,
      maximum: 200,
      q1: 125,
      q3: 175,
    },
  ],

  categorical_summary: [
    {
      column: "region",
      unique_count: 2,
      top_values: [
        {
          value: "North",
          count: 2,
          percentage: 66.67,
        },
        {
          value: "South",
          count: 1,
          percentage: 33.33,
        },
      ],
    },
  ],

  preview: {
    columns: [
      "region",
      "revenue",
    ],
    records: [
      ["North", 100],
      ["South", 200],
      ["North", null],
    ],
    preview_rows: 3,
    truncated: false,
  },

  warnings: [
    "Dataset contains 1 missing values.",
  ],
};

beforeEach(() => {
  vi.mocked(
    uploadDatasetForProfiling,
  ).mockReset();

  vi.mocked(
    uploadDatasetForProfiling,
  ).mockResolvedValue(response);
});

afterEach(cleanup);

function selectFile(
  filename = "sales.csv",
  content = "region,revenue\nNorth,100\n",
) {

  const file = new File(
    [content],
    filename,
    {
      type: "text/csv",
    },
  );

  fireEvent.change(
    screen.getByLabelText(
      "Select dataset",
    ),
    {
      target: {
        files: [file],
      },
    },
  );

  return file;
}

async function profileDataset() {
  selectFile();

  fireEvent.click(
    screen.getByRole("button", {
      name: "Profile dataset",
    }),
  );

  await screen.findByText(
    /Profiling complete/,
  );
}

describe("DatasetWorkspace", () => {

  it("renders the dataset workspace", () => {

    render(<DatasetWorkspace />);

    expect(
      screen.getByRole("heading", {
        name: "Understand your data.",
      }),
    ).toBeInTheDocument();

  });

  it("does not display fabricated initial statistics", () => {

    render(<DatasetWorkspace />);

    const overview =
      screen.getByRole("region", {
        name: "Dataset overview",
      });

    expect(
      within(overview).getAllByText("—"),
    ).toHaveLength(6);

  });

  it("disables profiling before file selection", () => {

    render(<DatasetWorkspace />);

    expect(
      screen.getByRole("button", {
        name: "Profile dataset",
      }),
    ).toBeDisabled();

  });

  it("accepts a CSV file", () => {

    render(<DatasetWorkspace />);

    selectFile();

    expect(
      screen.getByText("sales.csv"),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Profile dataset",
      }),
    ).toBeEnabled();

  });

  it("accepts an XLSX file", () => {

    render(<DatasetWorkspace />);

    selectFile("sales.xlsx");

    expect(
      screen.getByText("sales.xlsx"),
    ).toBeInTheDocument();

  });

  it("rejects unsupported files", () => {

    render(<DatasetWorkspace />);

    selectFile("sales.exe");

    expect(
      screen.getByRole("alert"),
    ).toHaveTextContent(
      "Please select a CSV or XLSX dataset.",
    );

  });

  it("rejects empty files", () => {

    render(<DatasetWorkspace />);

    selectFile("sales.csv", "");

    expect(
      screen.getByRole("alert"),
    ).toHaveTextContent(
      /empty or invalid/,
    );

  });

  it("removes the selected file", () => {

    render(<DatasetWorkspace />);

    selectFile();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Remove selected file",
      }),
    );

    expect(
      screen.queryByText("sales.csv"),
    ).not.toBeInTheDocument();

  });

  it("submits the selected dataset", async () => {

    render(<DatasetWorkspace />);

    const file = selectFile();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Profile dataset",
      }),
    );

    await screen.findByText(
      /Profiling complete/,
    );

    expect(
      uploadDatasetForProfiling,
    ).toHaveBeenCalledWith(file);

  });

  it("displays a loading state", async () => {

    let resolveProfile:
      (value: DatasetProfileResponse) => void =
        () => {};

    vi.mocked(
      uploadDatasetForProfiling,
    ).mockImplementationOnce(
      () => new Promise((resolve) => {
        resolveProfile = resolve;
      }),
    );

    render(<DatasetWorkspace />);

    selectFile();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Profile dataset",
      }),
    );

    expect(
      screen.getByRole("status"),
    ).toHaveTextContent(
      "Understanding your dataset",
    );

    expect(
      screen.getByRole("button", {
        name: "Profiling dataset...",
      }),
    ).toBeDisabled();

    resolveProfile(response);

    await screen.findByText(
      /Profiling complete/,
    );

  });

  it("displays the returned dataset preview", async () => {

    render(<DatasetWorkspace />);

    await profileDataset();

    const table =
      screen.getByRole("table", {
        name: "Dataset records",
      });

    expect(
      within(table).getByText("South"),
    ).toBeInTheDocument();

    expect(
      within(table).getByText("200"),
    ).toBeInTheDocument();

  });

  it("represents null preview values as missing", async () => {

    render(<DatasetWorkspace />);

    await profileDataset();

    const table =
      screen.getByRole("table", {
        name: "Dataset records",
      });

    expect(
      within(table).getByText("Missing"),
    ).toBeInTheDocument();

  });

  it("displays column profiles", async () => {

    render(<DatasetWorkspace />);

    await profileDataset();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Column profiles",
      }),
    );

    const table =
      screen.getByRole("table", {
        name: "Column profiles",
      });

    expect(
      within(table).getByText("Numeric"),
    ).toBeInTheDocument();

    expect(
      within(table).getByText("Categorical"),
    ).toBeInTheDocument();

  });

  it("displays numeric statistics", async () => {

    render(<DatasetWorkspace />);

    await profileDataset();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Statistics",
      }),
    );

    const table =
      screen.getByRole("table", {
        name: "Numeric statistics",
      });

    expect(
      within(table).getByText("175"),
    ).toBeInTheDocument();

  });

  it("displays categorical frequency information", async () => {

    render(<DatasetWorkspace />);

    await profileDataset();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Statistics",
      }),
    );

    expect(
      screen.getByRole("heading", {
        name: "Categorical statistics",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByText("North"),
    ).toBeInTheDocument();

  });

  it("displays data quality warnings", async () => {

    render(<DatasetWorkspace />);

    await profileDataset();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Data quality",
      }),
    );

    expect(
      screen.getByText(
        "Dataset contains 1 missing values.",
      ),
    ).toBeInTheDocument();

  });

  it("clears a completed dataset profile", async () => {

    render(<DatasetWorkspace />);

    await profileDataset();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Clear dataset",
      }),
    );

    expect(
      screen.queryByRole("table", {
        name: "Dataset records",
      }),
    ).not.toBeInTheDocument();

    expect(
      screen.getByRole("button", {
        name: "Profile dataset",
      }),
    ).toBeDisabled();

  });

  it("displays safe API errors", async () => {

    vi.mocked(
      uploadDatasetForProfiling,
    ).mockRejectedValueOnce(
      new ApiError(
        400,
        "The request could not be processed.",
      ),
    );

    render(<DatasetWorkspace />);

    selectFile();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Profile dataset",
      }),
    );

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(
      "The request could not be processed.",
    );

  });

  it("clears stale results after selecting a new file", async () => {

    render(<DatasetWorkspace />);

    await profileDataset();

    selectFile("updated.csv");

    expect(
      screen.queryByRole("table", {
        name: "Dataset records",
      }),
    ).not.toBeInTheDocument();

    expect(
      screen.getByText("updated.csv"),
    ).toBeInTheDocument();

  });

  it("renders HTML-like cell content as text", async () => {

    const unsafeValue =
      '<img src=x onerror="alert(1)">';

    vi.mocked(
      uploadDatasetForProfiling,
    ).mockResolvedValueOnce({
      ...response,
      preview: {
        ...response.preview,
        records: [
          [unsafeValue, 100],
          ["South", 200],
          ["North", null],
        ],
      },
    });

    const { container } =
      render(<DatasetWorkspace />);

    await profileDataset();

    expect(
      screen.getByText(unsafeValue),
    ).toBeInTheDocument();

    expect(
      container.querySelector(
        'img[src="x"]',
      ),
    ).toBeNull();

  });

});
