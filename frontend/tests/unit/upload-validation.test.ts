import {
  describe,
  expect,
  it,
} from "vitest";

import {
  validateUploadFile,
  getAllowedExtensions,
  formatFileSize,
  isResourceId,
  MAX_UPLOAD_BYTES,
} from "@/lib/upload-validation";

describe("upload validation", () => {

  it.each([
    "sales.csv",
    "sales.CSV",
    "sales.xlsx",
    "sales.XLSX",
  ])("accepts dataset %s", (name) => {

    expect(
      validateUploadFile(
        { name, size: 100 },
        "dataset",
      ),
    ).toBeNull();

  });

  it.each([
    "report.pdf",
    "report.PDF",
    "report.xlsx",
  ])("accepts document %s", (name) => {

    expect(
      validateUploadFile(
        { name, size: 100 },
        "document",
      ),
    ).toBeNull();

  });

  it.each([
    "sales.pdf",
    "sales.exe",
    "sales.xls",
    "sales",
    ".csv",
  ])("rejects invalid dataset %s", (name) => {

    expect(
      validateUploadFile(
        { name, size: 100 },
        "dataset",
      ),
    ).not.toBeNull();

  });

  it.each([
    "report.csv",
    "report.exe",
    "report.xls",
    "report.docx",
  ])("rejects invalid document %s", (name) => {

    expect(
      validateUploadFile(
        { name, size: 100 },
        "document",
      ),
    ).not.toBeNull();

  });

  it.each([
    "",
    " ",
    "../sales.csv",
    "folder\\sales.csv",
    "bad\u0000.csv",
    `${"x".repeat(256)}.csv`,
  ])("rejects invalid filename %j", (name) => {

    expect(
      validateUploadFile(
        { name, size: 100 },
        "dataset",
      ),
    ).not.toBeNull();

  });

  it.each([
    0,
    -1,
    NaN,
    Infinity,
    1.5,
  ])("rejects invalid file size %s", (size) => {

    expect(
      validateUploadFile(
        { name: "sales.csv", size },
        "dataset",
      ),
    ).not.toBeNull();

  });

  it("accepts the maximum permitted file size", () => {

    expect(
      validateUploadFile(
        {
          name: "sales.csv",
          size: MAX_UPLOAD_BYTES,
        },
        "dataset",
      ),
    ).toBeNull();

  });

  it("rejects files above the permitted size", () => {

    expect(
      validateUploadFile(
        {
          name: "sales.csv",
          size: MAX_UPLOAD_BYTES + 1,
        },
        "dataset",
      ),
    ).not.toBeNull();

  });

  it("returns supported dataset extensions", () => {

    expect(
      getAllowedExtensions("dataset"),
    ).toEqual([
      ".csv",
      ".xlsx",
    ]);

  });

  it("returns supported document extensions", () => {

    expect(
      getAllowedExtensions("document"),
    ).toEqual([
      ".pdf",
      ".xlsx",
    ]);

  });

});

describe("file size formatting", () => {

  it("formats bytes", () => {

    expect(
      formatFileSize(500),
    ).toBe("500 B");

  });

  it("formats kibibytes", () => {

    expect(
      formatFileSize(1024),
    ).toBe("1.0 KiB");

  });

  it("formats mebibytes", () => {

    expect(
      formatFileSize(1048576),
    ).toBe("1.00 MiB");

  });

  it("handles invalid size", () => {

    expect(
      formatFileSize(-1),
    ).toBe("Unknown size");

  });

});

describe("resource identifiers", () => {

  it("accepts a canonical UUID", () => {

    expect(
      isResourceId(
        "00000000-0000-4000-8000-000000000001",
      ),
    ).toBe(true);

  });

  it.each([
    "",
    null,
    123,
    "../admin",
    "invalid-uuid",
    "00000000-0000-4000-8000-00000000000A",
  ])("rejects invalid identifier %j", (value) => {

    expect(
      isResourceId(value),
    ).toBe(false);

  });

});
