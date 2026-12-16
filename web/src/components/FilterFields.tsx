import { formatMetric, formatSizeBand } from "../lib/format";
import type { Manifest } from "../types";
import { FilterSelect } from "./FilterSelect";

export interface FilterSelection {
  period: string;
  houseType: string;
  sizeBand: string;
  metric: string;
}

interface FilterFieldsProps {
  dimensions: Manifest["dimensions"];
  selection: Omit<FilterSelection, "period">;
  onSelectionChange: (next: Partial<FilterSelection>) => void;
  sizeOnly?: boolean;
}

export function FilterFields({ dimensions, selection, onSelectionChange, sizeOnly }: FilterFieldsProps) {
  function field(key: keyof FilterFieldsProps["selection"], label: string, values: string[], format = (value: string) => value) {
    return <FilterSelect variant="inline" aria-label={label} value={selection[key]} caption={format(selection[key])}
      className={key === "sizeBand" ? undefined : "filter-select-primary"}
      onChange={(event) => onSelectionChange({ [key]: event.target.value })}>
      {values.map((value) => <option key={value} value={value}>{format(value)}</option>)}
    </FilterSelect>;
  }

  return <>
    {!sizeOnly && field("houseType", "住宅类型", dimensions.houseTypes)}
    {!sizeOnly && field("metric", "指标", dimensions.metrics, formatMetric)}
    {field("sizeBand", "面积段", dimensions.sizeBands, (value) => value === "全部" ? "全部面积" : formatSizeBand(value))}
  </>;
}
