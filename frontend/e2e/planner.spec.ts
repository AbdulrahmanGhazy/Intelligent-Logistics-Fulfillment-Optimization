import { expect, test } from "@playwright/test";

test("generate a scenario, reopen its saved run and export allocations", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Delivery route").selectOption({ index: 0 });
  await page.getByText("Simulate lower capacity").click();
  await page.getByLabel("Item limit", { exact: true }).fill("1");
  await page.getByRole("button", { name: "Generate & save plan" }).click();
  const heading = page.getByRole("heading", { name: /Loading plan #/ });
  await expect(heading).toBeVisible({ timeout: 90000 });
  const title = await heading.innerText();
  const id = title.split("#")[1];
  await expect(page.getByText("of 1", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Run history" }).click();
  await page.getByRole("button", { name: "Plan #" + id, exact: true }).click();
  await expect(page.getByRole("heading", { name: title })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Export CSV" }).click();
  expect((await download).suggestedFilename()).toBe(`loading-plan-${id}.csv`);
});
