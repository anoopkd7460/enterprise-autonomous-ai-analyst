import { expect, test } from "@playwright/test";
import { loginAs, requireE2ERuntime, APP_ORIGIN } from "./helpers/auth";

test("Owner registers, selects, queries and disables an isolated PostgreSQL source", async ({ page }) => {
  requireE2ERuntime();
  const password = process.env.E2E_BUSINESS_READER_PASSWORD;
  if (!password) throw new Error("Isolated reader is required");
  await loginAs(page, "admin");
  await page.goto("/resources");
  await page.getByText("Manage business databases", { exact: true }).click();
  const form = page.locator("details form").filter({ hasText: "Test connection" });
  const name = "Sales " + Date.now();
  for (const [field, value] of Object.entries({
    name, host: "127.0.0.1", port: "55433", database: "e2e_business",
    username: "business_reader", password, tables: "sales",
  })) {
    await form.locator('[name="' + field + '"]').fill(value);
  }
  await form.getByText("Test connection").click();
  await expect(page.getByText("Connection and tables verified.")).toBeVisible();
  await expect(form.locator('[name="password"]')).toHaveValue("");
  await form.locator('[name="password"]').fill(password);
  await form.getByText("Register source").click();
  await expect(page.getByText("Source saved.")).toBeVisible();
  await page.goto("/analysis");
  const picker = page.getByLabel("Business database");
  await picker.selectOption({ label: name });
  const id = await picker.inputValue();
  expect(id).toBeTruthy();
  const headers = { Origin: APP_ORIGIN };
  const response = await page.request.post("/api/analysis", {
    headers, multipart: { question: "What are the total units sold?", source_id: id },
  });
  expect(response.status()).toBe(200);
  expect((await response.json()).answer).toContain("Total units sold: 100");
  await page.goto("/resources");
  await page.getByText("Manage business databases", { exact: true }).click();
  await page.getByLabel("Source to manage").selectOption(id);
  page.once("dialog", dialog => dialog.accept());
  await page.getByText("Disable source", { exact: true }).click();
  await expect(page.getByText("Source disabled.")).toBeVisible();
  const denied = await page.request.post("/api/analysis", {
    headers, multipart: { question: "What are the total units sold?", source_id: id },
  });
  expect(denied.status()).toBe(403);
});
