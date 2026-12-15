import { expect, test } from "@playwright/test";
import { chooseMonth, expectFilters, expectMonth } from "./filters";

test("heading filters, history and URL share a selection", async ({ page }) => {
  await page.goto("/?view=resale-all-mom&period=2026-07");
  const quick = page.getByRole("group", { name: "快捷筛选" });
  await quick.getByLabel("住宅类型").selectOption("新建商品住宅");
  await quick.getByLabel("面积段").selectOption("90m2及以下");
  await quick.getByLabel("指标").selectOption("累计平均");
  await expect(page).toHaveURL(/view=new-under-90-average/);
  await expect(page.locator(".city-matrix-cell")).toHaveCount(70);
  await quick.getByLabel("指标").selectOption("同比");
  await chooseMonth(page, "概览月份", "2025-12");
  await expectFilters(page, "新建商品住宅", "同比", "90m2及以下");
  await expectMonth(page, "概览月份", "2025-12");
  await page.getByRole("link", { name: "历史趋势" }).click();
  await expect(page.locator(".section-heading .month-trigger")).toHaveCount(0);
  await quick.getByLabel("指标").selectOption("环比");
  await page.getByRole("link", { name: "月度概览" }).click();
  await page.reload();
  await expectFilters(page, "新建商品住宅", "环比", "90m2及以下");
  await expectMonth(page, "概览月份", "2025-12");
});

test("browsing years only changes the draft; missing and partial months stay distinct", async ({ page }) => {
  await page.goto("/?view=resale-all-mom&period=2026-07");
  await expect(page.locator(".city-matrix-cell")).toHaveCount(70);
  const original = page.url();
  const trigger = page.getByRole("button", { name: "概览月份" });
  const panel = page.getByRole("dialog", { name: "选择概览月份" });
  await trigger.click();
  await expect(panel.locator(".month-grid button")).toHaveCount(12);
  await expect(panel.getByRole("button", { name: "2026年7月" })).toBeFocused();
  await panel.getByLabel("年份").click();
  await page.keyboard.press("Escape");
  await expect(panel).toBeVisible();
  await expect(panel.getByLabel("年份")).toBeFocused();
  await panel.getByLabel("年份").selectOption("2011");
  await expect(panel.getByLabel("上一年")).toBeDisabled();
  await expect(panel.getByLabel("2011年1月", { exact: true })).toBeDisabled();
  await expect(panel.getByLabel("2011年2月")).toContainText("69/70");
  await expect(page).toHaveURL(original);
  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();
  await expect(trigger).toBeFocused();
  await expectMonth(page, "概览月份", "2026-07");
  await trigger.click();
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expectMonth(page, "概览月份", "2026-03");
  await expect(page).toHaveURL(/period=2026-03/);
  await trigger.click();
  await panel.getByLabel("上一年").click();
  await expect(panel.getByLabel("年份")).toHaveValue("2025");
  await page.locator(".section-title").click();
  await expect(panel).toBeHidden();
  await expectMonth(page, "概览月份", "2026-03");
});

test("month panel and longest labels fit the viewport with reset available", async ({ page }) => {
  await page.goto("/?view=new-under-90-average&period=2026-07");
  for (const width of [320, 360, 375, 440, 768, 1440]) {
    await page.setViewportSize({ width, height: 680 });
    const heading = page.locator(".section-heading");
    await expect(heading.locator("select")).toHaveCount(3);
    const rows = await heading.locator("select").evaluateAll((items) => items.map((el) => el.getBoundingClientRect().y));
    expect(new Set(rows).size).toBe(1);
    if (width < 768) {
      const group = heading.getByRole("group", { name: "快捷筛选" });
      const bar = (await group.boundingBox())!;
      const cells = await group.locator(".filter-select").evaluateAll((items) => items.map((item) => {
        const label = item.querySelector(".filter-caption")!.getBoundingClientRect();
        const chevron = item.querySelector("svg")!.getBoundingClientRect();
        const target = item.querySelector("select")!.getBoundingClientRect();
        return { width: target.width, leftGap: label.left - target.left, rightGap: target.right - chevron.right };
      }));
      for (const cell of cells) {
        expect(cell.width).toBeCloseTo(bar.width / 3, 1);
        expect(cell.leftGap).toBeGreaterThan(0);
        expect(cell.rightGap).toBeCloseTo(cell.leftGap, 1);
      }
    }
    await expect(heading.getByRole("button", { name: "恢复默认筛选" })).toBeInViewport({ ratio: 1 });
    await heading.locator(".month-trigger").click();
    const panel = page.locator(".month-panel");
    await expect(panel.getByLabel("2026年1月", { exact: true })).toBeDisabled();
    await expect(panel).toBeInViewport({ ratio: 1 });
    if (width <= 480) {
      const bounds = (await panel.boundingBox())!;
      expect(bounds.x).toBe(12);
      expect(bounds.width).toBe(width - 24);
    }
    await page.keyboard.press("Escape");
  }
});

test("touching the edge of a mobile filter changes the selection without shifting the date", async ({ page, isMobile }) => {
  test.skip(!isMobile, "touch interaction");
  await page.setViewportSize({ width: 440, height: 950 });
  await page.goto("/");
  const month = page.getByRole("button", { name: "概览月份" });
  await expect(month).toBeVisible();
  const before = await month.boundingBox();
  const house = page.getByLabel("住宅类型", { exact: true });
  await house.tap({ position: { x: 5, y: 12 } });
  await house.getByRole("option", { name: "新建商品住宅" }).tap();
  await expect(house).toHaveValue("新建商品住宅");
  await expect(page.locator(".filter-caption").first()).toHaveText("新建商品住宅");
  await expect(page.getByRole("button", { name: "恢复默认筛选" })).toBeVisible();
  expect(await month.boundingBox()).toEqual(before);
});

test("footer retains coverage and definitions without a second filtering UI", async ({ page }) => {
  await page.goto("/");
  const notes = page.getByRole("button", { name: "数据说明", exact: true });
  await notes.click();
  const dialog = page.getByRole("dialog", { name: "数据说明" });
  await expect(dialog).toContainText("已发布月份数据完整");
  await expect(dialog).toContainText("累计平均同比：上年同期 = 100");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(notes).toBeFocused();
});
