// @vitest-environment jsdom

import "@testing-library/jest-dom/vitest";

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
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
  DocumentWorkspace,
} from "@/features/documents/document-workspace";

import {
  fetchDocuments,
  uploadBusinessDocument,
  removeBusinessDocument,
} from "@/services/document-service";

import { ApiError } from "@/services/api-client";

import type {
  DocumentMetadata,
  DocumentListResponse,
  DocumentUploadResponse,
} from "@/types/document";

vi.mock("@/services/document-service", () => ({
  fetchDocuments: vi.fn(),
  uploadBusinessDocument: vi.fn(),
  removeBusinessDocument: vi.fn(),
}));

const owned: DocumentMetadata = {
  resource_id: "00000000-0000-4000-8000-000000000001",
  filename: "report.pdf",
  access: "owner",
  status: "available",
  can_delete: true,
};

const shared: DocumentMetadata = {
  resource_id: "00000000-0000-4000-8000-000000000002",
  filename: "regional.xlsx",
  access: "granted",
  status: "available",
  can_delete: false,
};

const unavailable: DocumentMetadata = {
  resource_id: "00000000-0000-4000-8000-000000000003",
  filename: null,
  access: "owner",
  status: "unavailable",
  can_delete: true,
};

function makePage(
  documents: DocumentMetadata[] = [owned, shared],
  offset = 0,
  hasMore = false,
): DocumentListResponse {
  return {
    documents,
    offset,
    limit: 20,
    has_more: hasMore,
  };
}

const uploadResponse: DocumentUploadResponse = {
  resource_id: "00000000-0000-4000-8000-000000000004",
  filename: "new.pdf",
  chunk_count: 3,
  status: "indexed",
};

beforeEach(() => {
  vi.resetAllMocks();

  vi.mocked(fetchDocuments).mockResolvedValue(
    makePage(),
  );

  vi.mocked(uploadBusinessDocument).mockResolvedValue(
    uploadResponse,
  );

  vi.mocked(removeBusinessDocument).mockResolvedValue({
    resource_id: owned.resource_id,
    status: "deleted",
  });
});

afterEach(cleanup);

async function openWorkspace(canModify = true) {
  render(
    <DocumentWorkspace canModify={canModify} />,
  );

  await screen.findByRole("heading", {
    name: "report.pdf",
  });
}

function chooseFile(
  name = "new.pdf",
  content = "Test document",
) {
  const file = new File([content], name);

  fireEvent.change(
    screen.getByLabelText("Select document"),
    { target: { files: [file] } },
  );

  return file;
}

function clickUpload() {
  fireEvent.click(
    screen.getByRole("button", {
      name: "Index document",
    }),
  );
}

function requestDeletion() {
  fireEvent.click(
    screen.getByRole("button", {
      name: "Delete report.pdf",
    }),
  );
}

function confirmDeletion() {
  fireEvent.click(
    screen.getByRole("button", {
      name: "Confirm deletion",
    }),
  );
}

describe("DocumentWorkspace", () => {
  it("renders the document workspace", async () => {
    await openWorkspace();

    expect(
      screen.getByRole("heading", {
        name: "Knowledge within reach.",
      }),
    ).toBeInTheDocument();
  });

  it("loads the first authorized document page", async () => {
    await openWorkspace();

    expect(fetchDocuments).toHaveBeenCalledWith(20, 0);
  });

  it("renders owned and shared documents", async () => {
    await openWorkspace();

    expect(
      screen.getByRole("heading", {
        name: "regional.xlsx",
      }),
    ).toBeInTheDocument();

    expect(
      within(
        screen.getByRole("region", {
          name: "Document library",
        }),
      ).getByText("Shared with you", {
        exact: true,
      }),
    ).toBeInTheDocument();
  });

  it("displays the current-page document count", async () => {
    await openWorkspace();

    const overview = screen.getByRole("region", {
      name: "Document overview",
    });

    expect(
      within(overview).getByText("2", { exact: true }),
    ).toBeInTheDocument();
  });

  it("does not display fabricated counts while loading", () => {
    vi.mocked(fetchDocuments).mockImplementationOnce(
      () => new Promise<DocumentListResponse>(() => {}),
    );

    render(<DocumentWorkspace canModify />);

    const overview = screen.getByRole("region", {
      name: "Document overview",
    });

    expect(
      within(overview).getAllByText("—"),
    ).toHaveLength(4);
  });

  it("displays an empty library state", async () => {
    vi.mocked(fetchDocuments).mockResolvedValue(
      makePage([]),
    );

    render(<DocumentWorkspace canModify />);

    expect(
      await screen.findByRole("heading", {
        name: "No documents on this page",
      }),
    ).toBeInTheDocument();
  });

  it("handles unavailable document metadata", async () => {
    vi.mocked(fetchDocuments).mockResolvedValue(
      makePage([unavailable]),
    );

    render(<DocumentWorkspace canModify />);

    expect(
      await screen.findByRole("heading", {
        name: "Unavailable document",
      }),
    ).toBeInTheDocument();
  });

  it("handles document listing errors", async () => {
    vi.mocked(fetchDocuments).mockRejectedValueOnce(
      new ApiError(503, "Service unavailable."),
    );

    render(<DocumentWorkspace canModify />);

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent("Service unavailable.");
  });

  it("retries a failed document listing", async () => {
    vi.mocked(fetchDocuments).mockRejectedValueOnce(
      new ApiError(503, "Service unavailable."),
    );

    render(<DocumentWorkspace canModify />);

    await screen.findByRole("alert");

    fireEvent.click(
      screen.getByRole("button", {
        name: "Try again",
      }),
    );

    expect(
      await screen.findByRole("heading", {
        name: "report.pdf",
      }),
    ).toBeInTheDocument();
  });

  it("refreshes the document library", async () => {
    await openWorkspace();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Refresh library",
      }),
    );

    await waitFor(() => {
      expect(fetchDocuments).toHaveBeenCalledTimes(2);
    });
  });

  it("disables upload without a selected file", async () => {
    await openWorkspace();

    expect(
      screen.getByRole("button", {
        name: "Index document",
      }),
    ).toBeDisabled();
  });

  it.each(["new.pdf", "new.xlsx"])(
    "accepts supported file %s",
    async (filename) => {
      await openWorkspace();

      chooseFile(filename);

      expect(
        screen.getByText(filename),
      ).toBeInTheDocument();
    },
  );

  it("rejects unsupported file extensions", async () => {
    await openWorkspace();

    chooseFile("new.exe");

    expect(
      screen.getByRole("alert"),
    ).toHaveTextContent(
      "Please select a PDF or XLSX document.",
    );
  });

  it("uploads the selected document", async () => {
    await openWorkspace();

    const file = chooseFile();

    clickUpload();

    await screen.findByText(
      "new.pdf was indexed successfully.",
    );

    expect(uploadBusinessDocument)
      .toHaveBeenCalledWith(file);

    await waitFor(() => {
      expect(fetchDocuments).toHaveBeenCalledTimes(2);
    });
  });

  it("prevents repeated upload while indexing", async () => {
    let resolveUpload:
      (value: DocumentUploadResponse) => void = () => {};

    vi.mocked(uploadBusinessDocument).mockImplementationOnce(
      () => new Promise((resolve) => {
        resolveUpload = resolve;
      }),
    );

    await openWorkspace();

    chooseFile();
    clickUpload();

    const button = screen.getByRole("button", {
      name: "Indexing document...",
    });

    expect(button).toBeDisabled();

    fireEvent.click(button);

    expect(uploadBusinessDocument)
      .toHaveBeenCalledTimes(1);

    resolveUpload(uploadResponse);

    await screen.findByText(
      "new.pdf was indexed successfully.",
    );
  });

  it("displays upload failures", async () => {
    vi.mocked(uploadBusinessDocument).mockRejectedValueOnce(
      new ApiError(400, "Document could not be processed."),
    );

    await openWorkspace();

    chooseFile();
    clickUpload();

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(
      "Document could not be processed.",
    );
  });

  it("does not allow deletion of protected documents", async () => {
    await openWorkspace();

    expect(
      screen.queryByRole("button", {
        name: "Delete regional.xlsx",
      }),
    ).not.toBeInTheDocument();
  });

  it("requires explicit confirmation before deletion", async () => {
    await openWorkspace();

    requestDeletion();

    expect(
      screen.getByRole("group", {
        name: "Confirm document deletion",
      }),
    ).toBeInTheDocument();

    expect(removeBusinessDocument)
      .not.toHaveBeenCalled();
  });

  it("allows the user to cancel deletion", async () => {
    await openWorkspace();

    requestDeletion();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Cancel",
      }),
    );

    expect(
      screen.queryByRole("group", {
        name: "Confirm document deletion",
      }),
    ).not.toBeInTheDocument();

    expect(removeBusinessDocument)
      .not.toHaveBeenCalled();
  });

  it("deletes a document after confirmation", async () => {
    await openWorkspace();

    vi.mocked(fetchDocuments).mockResolvedValue(
      makePage([shared]),
    );

    requestDeletion();
    confirmDeletion();

    await screen.findByText(
      "Document deleted successfully.",
    );

    expect(removeBusinessDocument)
      .toHaveBeenCalledWith(owned.resource_id);

    await waitFor(() => {
      expect(
        screen.queryByRole("heading", {
          name: "report.pdf",
        }),
      ).not.toBeInTheDocument();
    });
  });

  it("distinguishes pending storage cleanup", async () => {
    vi.mocked(removeBusinessDocument).mockResolvedValueOnce({
      resource_id: owned.resource_id,
      status: "cleanup_pending",
    });

    await openWorkspace();

    requestDeletion();
    confirmDeletion();

    expect(
      await screen.findByText(
        "Document access has been revoked. Storage cleanup is pending.",
      ),
    ).toBeInTheDocument();
  });

  it("handles deletion failure", async () => {
    vi.mocked(removeBusinessDocument).mockRejectedValueOnce(
      new ApiError(403, "This operation is not permitted."),
    );

    await openWorkspace();

    requestDeletion();
    confirmDeletion();

    expect(
      await screen.findByRole("alert"),
    ).toHaveTextContent(
      "This operation is not permitted.",
    );
  });

  it("supports forward pagination", async () => {
    vi.mocked(fetchDocuments)
      .mockResolvedValueOnce(makePage([owned], 0, true))
      .mockResolvedValueOnce(makePage([shared], 20));

    await openWorkspace();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Next page",
      }),
    );

    await screen.findByRole("heading", {
      name: "regional.xlsx",
    });

    expect(fetchDocuments)
      .toHaveBeenLastCalledWith(20, 20);

    expect(
      screen.getByText("Page 2"),
    ).toBeInTheDocument();
  });

  it("supports backward pagination", async () => {
    vi.mocked(fetchDocuments)
      .mockResolvedValueOnce(makePage([owned], 0, true))
      .mockResolvedValueOnce(makePage([shared], 20))
      .mockResolvedValueOnce(makePage([owned]));

    await openWorkspace();

    fireEvent.click(
      screen.getByRole("button", {
        name: "Next page",
      }),
    );

    await screen.findByRole("heading", {
      name: "regional.xlsx",
    });

    fireEvent.click(
      screen.getByRole("button", {
        name: "Previous page",
      }),
    );

    await screen.findByRole("heading", {
      name: "report.pdf",
    });

    expect(fetchDocuments)
      .toHaveBeenLastCalledWith(20, 0);
  });

  it("disables unavailable pagination directions", async () => {
    await openWorkspace();

    expect(
      screen.getByRole("button", {
        name: "Previous page",
      }),
    ).toBeDisabled();

    expect(
      screen.getByRole("button", {
        name: "Next page",
      }),
    ).toBeDisabled();
  });

  it("permits viewers to browse documents", async () => {
    await openWorkspace(false);

    expect(
      screen.getByRole("heading", {
        name: "Read-only document access",
      }),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("heading", {
        name: "regional.xlsx",
      }),
    ).toBeInTheDocument();
  });

  it("hides mutation controls for viewers", async () => {
    await openWorkspace(false);

    expect(
      screen.queryByRole("button", {
        name: "Index document",
      }),
    ).not.toBeInTheDocument();

    expect(
      screen.queryByRole("button", {
        name: "Delete report.pdf",
      }),
    ).not.toBeInTheDocument();
  });

  it("renders hostile-looking filenames as text", async () => {
    const filename = '<img src=x onerror="alert(1)">.pdf';

    vi.mocked(fetchDocuments).mockResolvedValue(
      makePage([{ ...owned, filename }]),
    );

    const { container } = render(
      <DocumentWorkspace canModify />,
    );

    expect(
      await screen.findByRole("heading", {
        name: filename,
      }),
    ).toBeInTheDocument();

    expect(
      container.querySelector('img[src="x"]'),
    ).toBeNull();
  });
});
