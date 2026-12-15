import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { AppHeader } from "./components/AppHeader";
import { CitySearch } from "./components/CitySearch";
import { RotateCcw } from "lucide-react";
import { DataNotes } from "./components/DataNotes";
import { FilterFields, type FilterSelection } from "./components/FilterFields";
import { MonthSelect } from "./components/MonthSelect";
import { ScrollJump } from "./components/ScrollJump";
import { DataRetry } from "./components/DataRetry";
import { datasetForSelection, loadManifest, loadShard } from "./lib/data";
import { citySnapshotPeriods, dashboardSearch, readDashboardState, updateDashboardState, type DashboardState } from "./lib/dashboardState";
import type { DashboardSection, DatasetShard, Manifest } from "./types";

const DashboardContent = lazy(() => import("./components/DashboardContent"));
const CityContent = lazy(() => import("./components/CityContent"));
const CURRENT_YEAR = new Date().getFullYear();

interface LoadedShard {
  id: string;
  data: DatasetShard;
}

function Dashboard({ manifest }: { manifest: Manifest }) {
  const [state, setState] = useState(() => readDashboardState(manifest, window.location.search));
  const { section, datasetId, period, trendMode, overallRange } = state;
  const updateState = (next: Partial<DashboardState>) => setState((current) => updateDashboardState(manifest, current, next));
  const defaultDataset = useMemo(
    () => manifest.datasets.find((dataset) => dataset.id === manifest.defaultDataset) ?? manifest.datasets[0]!,
    [manifest],
  );
  const descriptor = manifest.datasets.find((dataset) => dataset.id === datasetId) ?? defaultDataset;
  const cityDescriptor = manifest.datasets.find((dataset) => dataset.id === state.cityDatasetId) ?? defaultDataset;
  const filterDescriptor = section === "cities" ? cityDescriptor : descriptor;
  const [loadedShard, setLoadedShard] = useState<LoadedShard | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [focusCityRequest, setFocusCityRequest] = useState(0);
  const scrollPositions = useRef(new Map<string, number>());
  const scrollKey = section === "cities" ? `${section}:${state.city}` : section;
  const activeScrollKey = useRef(scrollKey);
  const restoreScroll = useRef<number | null>(null);

  useEffect(() => {
    if (section === "cities") return;
    let active = true;
    setLoadError(null);
    loadShard(descriptor, manifest)
      .then((data) => {
        if (active) setLoadedShard({ id: descriptor.id, data });
      })
      .catch((error: unknown) => {
        if (active) setLoadError(error instanceof Error ? error.message : "数据加载失败");
      });
    return () => {
      active = false;
    };
  }, [descriptor, section, manifest, attempt]);

  useEffect(() => {
    window.history.replaceState(null, "", `${window.location.pathname}${dashboardSearch(manifest, state, window.location.search)}${window.location.hash}`);
  }, [manifest, state]);

  useEffect(() => {
    const restore = () => {
      scrollPositions.current.set(activeScrollKey.current, window.scrollY);
      setState(readDashboardState(manifest, window.location.search));
      setSearchOpen(false);
    };
    window.addEventListener("popstate", restore);
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    return () => {
      window.removeEventListener("popstate", restore);
      window.history.scrollRestoration = previous;
    };
  }, [manifest]);

  useLayoutEffect(() => {
    activeScrollKey.current = scrollKey;
    const target = scrollPositions.current.get(scrollKey) ?? 0;
    restoreScroll.current = target;
    const restore = () => {
      if (restoreScroll.current == null) return;
      const loading = document.querySelector(".app-main .content-loader, .app-main [aria-busy='true']");
      if (loading) return;
      window.scrollTo({ top: target, behavior: "instant" });
      restoreScroll.current = null;
      observer.disconnect();
      mutations.disconnect();
    };
    const observer = new ResizeObserver(restore);
    observer.observe(document.body);
    const mutations = new MutationObserver(restore);
    mutations.observe(document.querySelector(".app-main")!, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-busy"] });
    restore();
    const interrupt = () => {
      restoreScroll.current = null;
      observer.disconnect();
      mutations.disconnect();
    };
    window.addEventListener("wheel", interrupt, { passive: true });
    window.addEventListener("touchstart", interrupt, { passive: true });
    window.addEventListener("keydown", interrupt);
    window.addEventListener("pointerdown", interrupt);
    return () => {
      observer.disconnect();
      mutations.disconnect();
      window.removeEventListener("wheel", interrupt);
      window.removeEventListener("touchstart", interrupt);
      window.removeEventListener("keydown", interrupt);
      window.removeEventListener("pointerdown", interrupt);
    };
  }, [scrollKey]);

  const sectionHref = (next: DashboardSection) => `${window.location.pathname}${dashboardSearch(manifest, { ...state, section: next }, window.location.search)}`;
  const navigate = (nextSection: DashboardSection, changes: Partial<DashboardState> = {}) => {
    scrollPositions.current.set(scrollKey, window.scrollY);
    const next = updateDashboardState(manifest, state, { ...changes, section: nextSection });
    if (nextSection !== section || (nextSection === "cities" && next.city !== state.city)) {
      window.history.pushState(null, "", `${window.location.pathname}${dashboardSearch(manifest, next, window.location.search)}`);
    }
    setState(next);
  };

  const updateSelection = (next: Partial<FilterSelection>) => {
    if (section === "cities") {
      const sizeBand = next.sizeBand ?? cityDescriptor.sizeBand;
      const target = datasetForSelection(manifest, cityDescriptor.houseType, sizeBand, cityDescriptor.metric);
      const periods = citySnapshotPeriods(manifest, sizeBand);
      const candidate = next.period ?? state.cityPeriod;
      if (target) updateState({ cityDatasetId: target.id, cityPeriod: periods.includes(candidate) ? candidate : periods.at(-1)! });
      return;
    }
    const nextHouseType = next.houseType ?? descriptor.houseType;
    const nextSizeBand = next.sizeBand ?? descriptor.sizeBand;
    const nextMetric = next.metric ?? descriptor.metric;
    const target = datasetForSelection(manifest, nextHouseType, nextSizeBand, nextMetric);
    if (!target) return;
    const nextPeriod = next.period ?? period;
    updateState({ datasetId: target.id, period: target.periods.includes(nextPeriod) ? nextPeriod : target.periods.at(-1)! });
  };

  const defaultPeriod = defaultDataset.periods.at(-1)!;
  const hasFilters = section === "cities"
    ? cityDescriptor.sizeBand !== defaultDataset.sizeBand || state.cityPeriod !== defaultPeriod
    : descriptor.id !== defaultDataset.id || (section === "overview" && period !== defaultPeriod);
  const resetFilters = () => {
    if (section === "cities") {
      updateSelection({ sizeBand: defaultDataset.sizeBand, period: defaultPeriod });
      return;
    }
    updateState({ datasetId: defaultDataset.id, period: section === "overview" || !defaultDataset.periods.includes(period) ? defaultPeriod : period });
  };
  const resetControl = hasFilters && (
    <button type="button" className="icon-button filter-reset" title="恢复默认筛选" aria-label="恢复默认筛选"
      onClick={(event) => {
        event.currentTarget.closest(".section-heading")?.querySelector("select")?.focus({ preventScroll: true });
        resetFilters();
      }}>
      <RotateCcw size={16} />
    </button>
  );

  const shard = loadedShard?.id === descriptor.id ? loadedShard.data : null;
  const openCity = (city: string, context: Partial<DashboardState> = {}) => {
    setSearchOpen(false);
    navigate("cities", { ...context, city, intervalSelection: { ...state.intervalSelection, cities: [city] } });
    scrollPositions.current.set(`cities:${city}`, 0);
    window.scrollTo({ top: 0, behavior: "instant" });
    setFocusCityRequest((value) => value + 1);
  };
  const openSearch = () => setSearchOpen(true);

  return (
    <div className={`app-shell${searchOpen ? " has-overlay" : ""}`}>
      <CitySearch cities={manifest.cities} open={searchOpen} onClose={() => setSearchOpen(false)} onSelect={openCity} />
      <AppHeader
        title="全国 70 城房价指数"
        section={section}
        sectionHref={sectionHref}
        onSectionChange={navigate}
        searchOpen={searchOpen}
        onOpenSearch={openSearch}
      />

      <main className="app-main">
        {section === "cities" ? (
          <Suspense fallback={<div className="content-loader"><span /><span /><span /></div>}>
            <CityContent manifest={manifest} state={state} onChange={updateState} onOpenSearch={openSearch}
              onSelectionChange={updateSelection} resetControl={resetControl} focusRequest={focusCityRequest} />
          </Suspense>
        ) : <section className="dashboard-section" aria-labelledby="dashboard-section-title" data-section={section}>
          <div className="section-heading">
            <h2 id="dashboard-section-title" className="section-title">{section === "overview" ? "价格概览" : "价格趋势"}</h2>
            <div className="section-meta-row quick-filters" role="group" aria-label="快捷筛选">
              <FilterFields dimensions={manifest.dimensions} selection={descriptor} onSelectionChange={updateSelection} />
            </div>
            {section === "overview" && <MonthSelect label="概览月份" periods={descriptor.periods} value={period}
              coverage={descriptor.periodCoverage} total={manifest.cities.length} onChange={(period) => updateSelection({ period })} />}
            {resetControl}
          </div>
          {loadError && <DataRetry message={loadError} onRetry={() => setAttempt((value) => value + 1)} />}
          {!shard && !loadError && <div className="content-loader"><span /><span /><span /></div>}
          {shard && (
          <Suspense fallback={<div className="content-loader"><span /><span /><span /></div>}>
            <DashboardContent
              manifest={manifest}
              descriptor={descriptor}
              shard={shard}
              period={period}
              section={section}
              onViewCity={(city) => openCity(city, { cityDatasetId: descriptor.id, cityPeriod: period })}
              overviewTier={state.overviewTier}
              onOverviewTierChange={(overviewTier) => updateState({ overviewTier })}
              heatmapRange={state.heatmapRange}
              onHeatmapRangeChange={(heatmapRange) => updateState({ heatmapRange })}
              heatmapTier={state.heatmapTier}
              onHeatmapTierChange={(heatmapTier) => updateState({ heatmapTier })}
              trendMode={trendMode}
              onTrendModeChange={(trendMode) => updateState({ trendMode })}
              overallRange={overallRange}
              onOverallRangeChange={(overallRange) => updateState({ overallRange })}
            />
          </Suspense>
          )}
        </section>}
      </main>
      <ScrollJump />
      <footer id="app-footer" className="app-footer">
        <span className="footer-copyright">
          <span>© {CURRENT_YEAR} <a href="/">House Price Index</a></span>
          <a className="footer-github" href="https://github.com/taifuer/house_price_index" target="_blank"
            rel="noopener noreferrer" aria-label="GitHub 开源仓库" title="GitHub 开源仓库">
            <img src="/github.svg" width="16" height="16" alt="" />
          </a>
        </span>
        <span className="footer-separator" aria-hidden="true">·</span>
        <div className="footer-attribution">
          <span className="footer-source">
            {"数据来源于 "}
            <a href="https://www.stats.gov.cn/" target="_blank" rel="noreferrer">国家统计局</a>
            ，以官方发布为准
          </span>
          <DataNotes manifest={manifest} dataset={filterDescriptor} />
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setError(null);
    loadManifest()
      .then((value) => { if (active) setManifest(value); })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "页面数据加载失败"); });
    return () => { active = false; };
  }, [attempt]);

  if (error) return <DataRetry className="fatal-error" message={error} onRetry={() => setAttempt((value) => value + 1)} />;
  if (!manifest) return <div className="initial-loader" aria-label="页面加载中"><span /><span /><span /></div>;
  return <Dashboard manifest={manifest} />;
}
