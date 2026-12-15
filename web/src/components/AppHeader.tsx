import { Building2, ChartNoAxesCombined, LayoutDashboard, Search } from "lucide-react";
import { DASHBOARD_SECTIONS } from "../lib/dashboardState";
import type { DashboardSection } from "../types";

const NAV_ICONS = { overview: LayoutDashboard, history: ChartNoAxesCombined, cities: Building2 };

interface AppHeaderProps {
  title: string;
  section: DashboardSection;
  sectionHref: (section: DashboardSection) => string;
  onSectionChange: (section: DashboardSection) => void;
  searchOpen: boolean;
  onOpenSearch: () => void;
}

export function AppHeader({ title, section, sectionHref, onSectionChange, searchOpen, onOpenSearch }: AppHeaderProps) {
  return (
    <header className="app-header">
      <div className="app-header-inner">
        <h1 className="app-title">
          <a href="/">{title}</a>
        </h1>
        <nav className="task-navigation" aria-label="数据视图" inert={searchOpen}>
          {DASHBOARD_SECTIONS.map((item) => {
            const Icon = NAV_ICONS[item.value];
            return (
            <a
              key={item.value}
              href={sectionHref(item.value)}
              aria-current={section === item.value ? "page" : undefined}
              onClick={(event) => {
                if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                onSectionChange(item.value);
              }}
            >
              <Icon size={20} strokeWidth={1.8} aria-hidden="true" /><span>{item.label}</span>
            </a>
          ); })}
        </nav>
        <div className="header-tools">
          <button type="button" className="header-tool search-toggle" onClick={onOpenSearch}
            title="搜索城市" aria-label="搜索城市" aria-controls="city-search-dialog" aria-haspopup="dialog" aria-expanded={searchOpen}>
            <Search size={19} />
          </button>
        </div>
      </div>
    </header>
  );
}
