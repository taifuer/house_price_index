import { expect, type Page } from "@playwright/test";
import { formatPeriod } from "../src/lib/format";

export async function chooseMonth(page: Page, label: string, period: string) {
  await page.getByRole("button", { name: label, exact: true }).click();
  const panel = page.getByRole("dialog", { name: `选择${label}` });
  await panel.getByRole("combobox", { name: "年份" }).selectOption(period.slice(0, 4));
  await panel.getByRole("button", { name: formatPeriod(period), exact: true }).click();
}

export async function expectMonth(page: Page, label: string, period: string) {
  await expect(page.getByRole("button", { name: label, exact: true })).toHaveText(formatPeriod(period));
}

export async function expectFilters(page: Page, house: string, metric: string, sizeBand = "全部") {
  const quick = page.getByRole("group", { name: "快捷筛选" });
  await expect(quick.getByLabel("住宅类型")).toHaveValue(house);
  await expect(quick.getByLabel("面积段")).toHaveValue(sizeBand);
  await expect(quick.getByLabel("指标")).toHaveValue(metric);
}
