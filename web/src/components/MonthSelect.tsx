import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { formatPeriod } from "../lib/format";
import { FilterSelect } from "./FilterSelect";

interface MonthSelectProps {
  periods: string[];
  value: string;
  onChange: (period: string) => void;
  label: string;
  variant?: "field" | "inline";
  coverage?: number[];
  total?: number;
}

export function MonthSelect({ periods, value, onChange, label, variant = "inline", coverage, total }: MonthSelectProps) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [year, setYear] = useState<string | null>(null);
  const open = year !== null;

  function close() {
    setYear(null);
    trigger.current?.focus({ preventScroll: true });
  }

  useLayoutEffect(() => {
    const anchor = trigger.current;
    const popup = panel.current;
    if (!open || !anchor || !popup) return;

    // Keep the panel inside the viewport, even for interval controls near the bottom.
    const position = () => {
      const rect = anchor.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > window.innerHeight) {
        setYear(null);
        return;
      }
      const { offsetHeight: height, offsetWidth: width } = popup;
      const bottom = window.innerHeight - height - 8;
      const below = rect.bottom + 6 <= bottom || window.innerHeight - rect.bottom >= rect.top;
      const top = below ? rect.bottom + 6 : rect.top - height - 6;
      popup.style.top = `${Math.max(8, Math.min(top, bottom))}px`;
      const edge = 12;
      popup.style.left = `${Math.max(edge, Math.min(rect.left, document.documentElement.clientWidth - width - edge))}px`;
    };
    const dismiss = (event: Event) => {
      const target = event.target as Node;
      if (!popup.contains(target) && !anchor.contains(target)) setYear(null);
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(popup);
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("focusin", dismiss);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open]);

  useLayoutEffect(() => {
    const popup = panel.current;
    if (!popup || (popup.contains(document.activeElement) && !document.activeElement?.matches(":disabled"))) return;
    // Changing years can remove the focused month or disable the year arrow.
    const selected = popup.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
    (selected ?? popup.querySelector("select"))?.focus({ preventScroll: true });
  }, [year]);

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    // With a customizable native select, option key events bubble into this dialog.
    if (event.target instanceof HTMLOptionElement) return;
    if (event.key === "Escape") {
      event.stopPropagation();
      event.preventDefault();
      close();
      return;
    }
    const controls = event.currentTarget.querySelectorAll<HTMLElement>("button:enabled, select:enabled");
    if (event.key === "Tab" && event.target === controls[event.shiftKey ? 0 : controls.length - 1]) {
      event.preventDefault();
      close();
      return;
    }
    const offset: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4 };
    const step = offset[event.key];
    const months = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[aria-pressed]"));
    const index = months.indexOf(event.target as HTMLButtonElement);
    if (!step || index < 0) return;
    event.preventDefault();
    let next = index + step;
    while (months[next]?.disabled) next += step;
    months[next]?.focus();
  }

  const button = <span className={`filter-select filter-select-${variant} month-select`}>
    <button ref={trigger} type="button" className="month-trigger" value={value} disabled={!periods.length}
      aria-label={label} aria-describedby={id} aria-haspopup="dialog" aria-expanded={open}
      onClick={() => setYear(open ? null : value.slice(0, 4))}>
      {variant === "inline" && <CalendarDays size={16} aria-hidden="true" />}
      <span id={id}>{formatPeriod(value)}</span>
    </button>
    <ChevronDown size={16} aria-hidden="true" />
  </span>;
  if (!open) return button;

  const years = [...new Set(periods.map((p) => p.slice(0, 4)))].reverse();
  const index = years.indexOf(year);
  const previous = years[index + 1];
  const next = years[index - 1];
  return <>{button}{createPortal(
    <div ref={panel} className="month-panel" role="dialog" aria-label={`选择${label}`} onKeyDown={handleKey}>
      <div className="month-year">
        <button type="button" aria-label="上一年" title="上一年" disabled={!previous} onClick={() => setYear(previous!)}>
          <ChevronLeft size={18} />
        </button>
        <FilterSelect variant="inline" aria-label="年份" value={year} onChange={(event) => setYear(event.target.value)}>
          {years.map((y) => <option key={y} value={y}>{y}年</option>)}
        </FilterSelect>
        <button type="button" aria-label="下一年" title="下一年" disabled={!next} onClick={() => setYear(next!)}>
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="month-grid">
        {Array.from({ length: 12 }, (_, i) => {
          const period = `${year}-${String(i + 1).padStart(2, "0")}`;
          const periodIndex = periods.indexOf(period);
          const count = coverage?.[periodIndex];
          const partial = count != null && total && count < total ? `${count}/${total}` : "";
          return <button key={period} type="button" aria-label={formatPeriod(period)} aria-pressed={value === period}
            aria-description={partial || undefined} disabled={periodIndex < 0}
            onClick={() => { close(); if (period !== value) onChange(period); }}>
            {i + 1}月{partial && <small>{partial}</small>}
          </button>;
        })}
      </div>
    </div>, document.body,
  )}</>;
}
