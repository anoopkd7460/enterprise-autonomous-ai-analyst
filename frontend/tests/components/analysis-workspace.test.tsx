// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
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
  AnalysisWorkspace,
} from "@/features/analysis/analysis-workspace";

import {
  runAnalysis,
} from "@/services/analysis-service";

import {
  ApiError,
} from "@/services/api-client";

import type {
  AnalysisResponse,
} from "@/types/analysis";

vi.mock(
  "@/services/analysis-service",
  () => ({
    runAnalysis: vi.fn(),
  }),
);

const response: AnalysisResponse = {
  question: "Analyze regional sales.",
  answer: "North region revenue increased.",
  chart: null,
  dataset_metadata: null,
};

beforeEach(() => {
  vi.mocked(runAnalysis)
    .mockReset()
    .mockResolvedValue(response);
});

afterEach(cleanup);

function enterQuestion(
  question = "Analyze regional sales.",
) {
  fireEvent.change(
    screen.getByLabelText("Business question"),
    {
      target: {
        value: question,
      },
    },
  );
}

function submitQuestion() {
  fireEvent.click(
    screen.getByRole("button", {
      name: "Run analysis",
    }),
  );
}

describe("AnalysisWorkspace", () => {
  it("renders the analyst workspace", () => {
    render(<AnalysisWorkspace />);

    expect(
      screen.getByRole("heading", {
        name: "Ask. Analyze. Discover.",
      }),
    ).toBeInTheDocument();
  });

  it("displays the initial empty state", () => {
    render(<AnalysisWorkspace />);

    expect(
      screen.getByText(
        "Discover your next insight",
      ),
    ).toBeInTheDocument();
  });

  it("disables submission for empty questions", () => {
    render(<AnalysisWorkspace />);

    expect(
      screen.getByRole("button", {
        name: "Run analysis",
      }),
    ).toBeDisabled();
  });

  it("populates suggested questions without executing them", () => {
    render(<AnalysisWorkspace />);

    fireEvent.click(
      screen.getByRole("button", {
        name: "Summarize regional sales performance.",
      }),
    );

    expect(
      screen.getByLabelText("Business question"),
    ).toHaveValue(
      "Summarize regional sales performance.",
    );

    expect(
      runAnalysis,
    ).not.toHaveBeenCalled();
  });

  it("submits a business question", async () => {
    render(<AnalysisWorkspace />);

    enterQuestion();
    submitQuestion();

    await waitFor(() => {
      expect(
        runAnalysis,
      ).toHaveBeenCalledWith({
        question: "Analyze regional sales.",
        file: undefined,
      });
    });
  });

  it("renders the actual analysis response", async () => {
    render(<AnalysisWorkspace />);

    enterQuestion();
    submitQuestion();

    expect(
      await screen.findByText(
        "North region revenue increased.",
      ),
    ).toBeInTheDocument();
  });

  it("shows a running state and prevents duplicate submissions", async () => {
    let resolveRequest:
      (result: AnalysisResponse) => void =
      () => {};

    vi.mocked(runAnalysis)
      .mockReturnValueOnce(
        new Promise<AnalysisResponse>(
          (resolve) => {
            resolveRequest = resolve;
          },
        ),
      );

    render(<AnalysisWorkspace />);

    enterQuestion();
    submitQuestion();

    const button = screen.getByRole(
      "button",
      {
        name: "Analyzing...",
      },
    );

    expect(button).toBeDisabled();

    expect(
      screen.getByText(
        "Analyzing your question",
      ),
    ).toBeInTheDocument();

    fireEvent.click(button);

    expect(
      runAnalysis,
    ).toHaveBeenCalledOnce();

    resolveRequest(response);

    expect(
      await screen.findByText(
        response.answer,
      ),
    ).toBeInTheDocument();
  });

  it("displays safe API error messages", async () => {
    vi.mocked(runAnalysis)
      .mockRejectedValueOnce(
        new ApiError(
          403,
          "Analysis execution is not permitted.",
        ),
      );

    render(<AnalysisWorkspace />);

    enterQuestion();
    submitQuestion();

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(
      "Analysis execution is not permitted.",
    );
  });

  it("does not expose unexpected exception details", async () => {
    vi.mocked(runAnalysis)
      .mockRejectedValueOnce(
        new Error("Private backend diagnostic"),
      );

    render(<AnalysisWorkspace />);

    enterQuestion();
    submitQuestion();

    const alert =
      await screen.findByRole("alert");

    expect(alert).toHaveTextContent(
      "Unable to complete the analysis.",
    );

    expect(alert).not.toHaveTextContent(
      "Private backend diagnostic",
    );
  });

  it("accepts a valid CSV attachment", async () => {
    render(<AnalysisWorkspace />);

    const file = new File(
      ["region,revenue\nNorth,100"],
      "sales.csv",
      { type: "text/csv" },
    );

    fireEvent.change(
      screen.getByLabelText("Select CSV dataset"),
      {
        target: {
          files: [file],
        },
      },
    );

    expect(
      screen.getByText("sales.csv"),
    ).toBeInTheDocument();

    enterQuestion();
    submitQuestion();

    await waitFor(() => {
      expect(
        runAnalysis,
      ).toHaveBeenCalledWith({
        question: "Analyze regional sales.",
        file,
      });
    });
  });

  it("rejects unsupported attachments", () => {
    render(<AnalysisWorkspace />);

    const file = new File(
      ["data"],
      "invalid.exe",
    );

    fireEvent.change(
      screen.getByLabelText("Select CSV dataset"),
      {
        target: {
          files: [file],
        },
      },
    );

    expect(
      screen.getByRole("alert"),
    ).toHaveTextContent(
      "Only CSV datasets are supported here.",
    );
  });

  it("removes an attached dataset", () => {
    render(<AnalysisWorkspace />);

    fireEvent.change(
      screen.getByLabelText("Select CSV dataset"),
      {
        target: {
          files: [
            new File(["a,b\n1,2"], "sales.csv"),
          ],
        },
      },
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Remove dataset",
      }),
    );

    expect(
      screen.queryByText("sales.csv"),
    ).not.toBeInTheDocument();
  });

  it("renders backend dataset metadata", async () => {
    vi.mocked(runAnalysis)
      .mockResolvedValueOnce({
        ...response,
        dataset_metadata: {
          filename: "sales.csv",
          rows: 1500,
          columns: 5,
          numeric_columns: 3,
          missing_values: 0,
        },
      });

    render(<AnalysisWorkspace />);

    enterQuestion();
    submitQuestion();

    expect(
      await screen.findByText(
        "Dataset overview",
      ),
    ).toBeInTheDocument();

    expect(
      screen.getByText("1,500"),
    ).toBeInTheDocument();
  });

  it("renders generated HTML as plain text", async () => {
    const answer =
      '<img src=x onerror="alert(1)">';

    vi.mocked(runAnalysis)
      .mockResolvedValueOnce({
        ...response,
        answer,
      });

    const { container } =
      render(<AnalysisWorkspace />);

    enterQuestion();
    submitQuestion();

    expect(
      await screen.findByText(answer),
    ).toBeInTheDocument();

    expect(
      container.querySelector("img"),
    ).toBeNull();
  });

  it("does not display internal architecture panels", () => {
    render(<AnalysisWorkspace />);

    expect(
      screen.queryByRole("heading", {
        name: /architecture|agent trace|generated sql/i,
      }),
    ).not.toBeInTheDocument();
  });

  it("clears completed analysis results", async () => {
    render(<AnalysisWorkspace />);

    enterQuestion();
    submitQuestion();

    await screen.findByText(
      response.answer,
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "Clear",
      }),
    );

    expect(
      screen.getByText(
        "Discover your next insight",
      ),
    ).toBeInTheDocument();

    expect(
      screen.queryByText(response.answer),
    ).not.toBeInTheDocument();
  });
});
