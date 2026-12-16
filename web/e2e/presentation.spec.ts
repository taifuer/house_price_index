import { chooseMonth } from "./filters";
import { expect, test } from "@playwright/test";
import type { DatasetShard, Manifest } from "../src/types";
import { formatPct, roundOne } from "../src/lib/format";

test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => { throw error; });
});

test("city matrix stays chart-only and follows monthly filters", async ({ page }) => {
  await page.goto("/?view=resale-all-mom&period=2026-08");
  const overview = page.locator(".city-overview");
  await expect(overview.locator(".city-matrix-cell")).toHaveCount(70);
  const manifest = await (await page.request.get("/data/manifest.json")).json() as Manifest;
  const descriptor = manifest.datasets.find((dataset) => dataset.id === "new-all-mom")!;
  const shard = await (await page.request.get(`/data/${descriptor.path}`)).json() as DatasetShard;
  for (const period of ["2026-08", "2026-07"]) {
    await page.getByLabel("住宅类型", { exact: true }).selectOption("新建商品住宅");
    await chooseMonth(page, "概览月份", period);
    const values = shard.values[shard.periods.indexOf(period)]!;
    const orderedValues = ["一线", "二线", "三线"].flatMap((tier) => manifest.cities.flatMap((city, index) => city.tier === tier ? [values[index]] : []));
    await expect(overview.locator(".city-matrix-cell > strong")).toHaveText(orderedValues.map((value) => value == null ? "—" : formatPct(roundOne(value - 100))));
    await expect(overview.getByRole("table")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "数据表", exact: true })).toHaveCount(0);
  }
});

test("city trends retain chart controls and the monthly snapshot without table mode", async ({ page }) => {
  await page.goto("/?section=cities&city=北京&cities=北京,上海&cityRange=3y");
  const trend = page.locator(".city-trend-chart");
  await expect(trend.locator(".chart-canvas svg")).toBeVisible();
  const controls = page.locator(".city-history-controls");
  await expect(controls.locator(".city-tag-name")).toHaveText(["北京", "上海"]);
  await expect(page.locator(".city-snapshot-table tbody tr")).toHaveCount(2);
  await expect(page.getByRole("button", { name: "数据表", exact: true })).toHaveCount(0);
  await expect(trend.getByRole("table")).toHaveCount(0);
  await controls.getByRole("button", { name: "全部", exact: true }).click();
  await page.getByRole("combobox", { name: "走势指标", exact: true }).selectOption("累计平均");
  await expect(trend.locator(".trend-note")).toContainText("数据缺失");
  await page.reload();
  await expect(controls.getByRole("button", { name: "全部", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(trend.locator(".chart-canvas svg")).toBeVisible();
  await controls.getByRole("button", { name: "移除上海", exact: true }).click();
  await expect(controls.getByRole("button", { name: "移除北京", exact: true })).toHaveCount(0);
  await expect(trend.locator(".chart-canvas")).toHaveCount(1);
  await expect(page.locator(".city-history-table tbody tr")).toHaveCount(12);
});

test("dropdowns use consistent typography with one shared historical toolbar", async ({ page }, testInfo) => {
  await page.goto("/?section=cities");
  await expect(page.locator(".city-trend-chart .chart-canvas svg")).toBeVisible();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const styles = await page.locator(".app-main .filter-select-field :is(select, .month-trigger)").evaluateAll((selects) => selects.map((select) => {
      const style = getComputedStyle(select);
      return [style.fontSize, style.fontWeight, style.lineHeight, style.height, style.borderRadius, style.padding];
    }));
    expect(styles).toHaveLength(3);
    for (const style of styles) expect(style).toEqual(styles[0]);
    expect(styles[0]!.slice(0, 2)).toEqual(["13px", "500"]);
    expect(styles[0]![3]).toBe("44px");
    await expect(page.locator(".filter-select-inline.month-select .month-trigger")).toHaveCSS("height", "40px");
    await expect(page.locator(".filter-select-compact select")).toHaveCSS("height", "40px");
    for (const label of await page.locator(".city-history-filters label > span:first-child").all()) {
      await expect(label).toHaveCSS("font-size", "13px");
      await expect(label).toHaveCSS("line-height", "20px");
    }
    await expect(page.locator(".app-main .segmented")).toHaveCount(1);
    for (const range of await page.locator(".app-main .segmented").all()) {
      expect((await range.boundingBox())!.height).toBe(40);
    }
    const controls = (await page.locator(".city-history-controls").boundingBox())!;
    const heading = (await page.locator(".city-trend-chart .chart-heading-row").boundingBox())!;
    expect(heading.y).toBeGreaterThanOrEqual(controls.y + controls.height);
    expect(Math.abs(controls.x - heading.x)).toBeLessThanOrEqual(1);
    await expect(page.locator(".app-main .city-picker")).toHaveCount(1);
    await expect(page.getByLabel("面积段", { exact: true })).toHaveCSS("height", "40px");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    if (width === 390 || width === 1440) {
      await page.screenshot({ path: `/tmp/house-refined-city-${width}-${testInfo.project.name}.png`, fullPage: true });
    }
  }
});

test("all task views share compact and field control sizes at narrow and desktop widths", async ({ page }) => {
  await page.goto("/");
  for (const width of [320, 360, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [section, count] of [["月度概览", 1], ["历史趋势", 4], ["城市看板", 1]] as const) {
      await page.getByRole("navigation").getByRole("link", { name: section, exact: true }).click();
      await expect(page.locator(".app-main .segmented")).toHaveCount(count);
      const controls = await page.locator(".app-main .segmented, .app-main .filter-select :is(select, .month-trigger)").evaluateAll((elements) => elements.map((element) => ({
        height: element.getBoundingClientRect().height,
        overflow: element.scrollWidth - element.clientWidth,
        field: element.parentElement?.classList.contains("filter-select-field"),
      })));
      for (const control of controls) {
        expect(control.height).toBe(control.field ? 44 : 40);
        expect(control.overflow).toBeLessThanOrEqual(1);
      }
      const clippedLabels = await page.locator(".app-main .segmented button").evaluateAll((buttons) => buttons.filter((button) =>
        button.scrollWidth > button.clientWidth + 1 || button.scrollHeight > button.clientHeight + 1,
      ).map((button) => button.textContent));
      expect(clippedLabels).toEqual([]);
      const quick = page.getByRole("group", { name: "快捷筛选" });
      const labels = await quick.getByRole("combobox").evaluateAll((items) => items.map((item) => item.getAttribute("aria-label")));
      expect(labels).toEqual(section === "城市看板" ? ["面积段"] : ["住宅类型", "指标", "面积段"]);
      const values = quick.locator(width < 768 ? ".filter-caption" : "select");
      const quickFonts = await values.evaluateAll((items) => items.map((item) => {
        const { fontWeight, fontSize } = getComputedStyle(item);
        return { fontWeight, fontSize };
      }));
      expect(quickFonts.map((font) => font.fontWeight)).toEqual(section === "城市看板" ? ["500"] : ["600", "600", "500"]);
      const quickSize = width < 340 ? "12px" : width < 375 ? "13px" : "14px";
      for (const { fontSize } of quickFonts) expect(fontSize).toBe(quickSize);
      const controlFonts = await page.locator(".app-main .segmented button, .app-main .month-trigger, .app-main select:not(.quick-filters select)").evaluateAll((elements) =>
        elements.map((element) => {
          const { fontSize, fontWeight, lineHeight } = getComputedStyle(element);
          return { fontSize, fontWeight, lineHeight,
            headingMonth: element.matches(".section-heading .month-trigger"),
            inactive: element.matches(".segmented button:not(.is-active)") };
        }),
      );
      for (const { fontSize, fontWeight, lineHeight, headingMonth, inactive } of controlFonts) {
        expect(fontSize).toBe(headingMonth ? "14px" : "13px");
        expect(fontWeight).toBe(headingMonth ? "600" : inactive ? "400" : "500");
        expect(lineHeight).toBe("20px");
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    }
  }
});

test("page and chart headings keep a shared readable hierarchy across all views", async ({ page }, testInfo) => {
  await page.goto("/?period=2026-08&city=乌鲁木齐");
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const section of ["月度概览", "历史趋势", "城市看板"]) {
      await page.getByRole("navigation").getByRole("link", { name: section, exact: true }).click();
      await expect(page.locator(".chart-canvas svg").first()).toBeVisible();
      const title = page.locator(".section-title, .city-page-title");
      await expect(title).toHaveCSS("font-size", width < 768 ? "18px" : "20px");
      await expect(title).toHaveCSS("line-height", width < 768 ? "26px" : "28px");
      await expect(title).toHaveCSS("font-weight", "600");
      await expect(page.locator(".section-heading")).toHaveCSS("min-height", width < 768 ? "44px" : "48px");
      const chartTitles = page.locator(".chart-block h3");
      expect(await chartTitles.count()).toBeGreaterThan(0);
      for (const heading of await chartTitles.all()) {
        await expect(heading).toHaveCSS("font-size", "16px");
        await expect(heading).toHaveCSS("line-height", "24px");
        await expect(heading).toHaveCSS("font-weight", "600");
      }
      const clipped = await page.locator(".app-title, .section-title, .city-page-title, .chart-block h3, .summary-item strong").evaluateAll((elements) =>
        elements.filter((element) => element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1).map((element) => element.textContent),
      );
      expect(clipped).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
      if (width === 390 || width === 1440) {
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
        await page.screenshot({ path: `/tmp/house-type-${width}-${section}-${testInfo.project.name}.png` });
      }
    }
  }
});

test("footer uses equal separator gaps and centered mobile lines without overflow", async ({ page }, testInfo) => {
  await page.goto("/?section=cities");
  await expect(page.locator(".city-trend-chart .chart-canvas svg")).toBeVisible();
  await expect(page.locator(".interval-index-chart .chart-canvas svg")).toBeVisible();
  const footer = page.locator(".app-footer");
  await expect(footer.locator(".footer-source")).toHaveText("数据来源于 国家统计局，以官方发布为准");
  const home = footer.getByRole("link", { name: "House Price Index", exact: true });
  await expect(home).toHaveCSS("font-weight", "600");
  await expect(home).toHaveAttribute("href", "/");
  const github = footer.getByRole("link", { name: "GitHub 开源仓库" });
  await expect(github).toHaveAttribute("href", "https://github.com/taifuer/house_price_index");
  await expect(github).toHaveAttribute("target", "_blank");
  await expect(github.locator("img")).toHaveJSProperty("naturalWidth", 16);
  await expect(footer.getByRole("link", { name: "国家统计局", exact: true })).toHaveAttribute("href", "https://www.stats.gov.cn/");
  const notesButton = footer.getByRole("button", { name: "数据说明", exact: true });
  await expect(notesButton).toHaveText("");
  await expect(notesButton.locator("svg")).toBeVisible();
  const separator = footer.locator(".footer-separator");
  await expect(separator).toHaveCount(1);
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await footer.scrollIntoViewIfNeeded();
    const copyright = (await footer.locator(".footer-copyright").boundingBox())!;
    const source = (await footer.locator(".footer-source").boundingBox())!;
    const attribution = (await footer.locator(".footer-attribution").boundingBox())!;
    const notes = (await notesButton.boundingBox())!;
    expect(notes.x).toBeGreaterThanOrEqual(source.x + source.width);
    expect(notes.x + notes.width).toBeLessThanOrEqual(width);
    expect(notes.y + notes.height / 2).toBeCloseTo(source.y + source.height / 2, 1);
    if (width < 768) {
      await expect(footer).toHaveCSS("font-size", "12px");
      await expect(footer).toHaveCSS("line-height", "20px");
      await expect(footer).toHaveCSS("border-top-width", "0px");
      await expect(footer).toHaveCSS("position", "static");
      await expect(separator).toBeHidden();
      expect(Math.abs(copyright.x + copyright.width / 2 - width / 2)).toBeLessThanOrEqual(1);
      expect(Math.abs(attribution.x + attribution.width / 2 - width / 2)).toBeLessThanOrEqual(1);
      expect(source.y).toBeGreaterThanOrEqual(copyright.y + copyright.height);
      expect(source.height).toBe(20);
    } else {
      await expect(footer).toHaveCSS("font-size", "13px");
      const divider = (await separator.boundingBox())!;
      expect(divider.x - copyright.x - copyright.width).toBeCloseTo(8, 1);
      expect(source.x - divider.x - divider.width).toBeCloseTo(8, 1);
      expect(Math.abs(copyright.y - source.y)).toBeLessThanOrEqual(1);
    }
    expect(source.x).toBeGreaterThanOrEqual(16);
    expect(source.x + source.width).toBeLessThanOrEqual(width - 16);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await footer.screenshot({ path: `/tmp/house-refined-footer-${width}-${testInfo.project.name}.png` });
  }
});
