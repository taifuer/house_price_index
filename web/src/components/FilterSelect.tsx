import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { ChevronDown } from "lucide-react";

interface FilterSelectProps extends ComponentPropsWithoutRef<"select"> {
  variant?: "field" | "compact" | "inline";
  caption?: string;
}

export const FilterSelect = forwardRef<HTMLSelectElement, FilterSelectProps>(
  ({ children, variant = "field", caption, className = "", ...props }, ref) => (
    <span className={`filter-select filter-select-${variant} ${className}`}>
      {caption && <span className="filter-caption" aria-hidden="true">{caption}</span>}
      <select ref={ref} {...props}>{children}</select>
      <ChevronDown size={16} aria-hidden="true" />
    </span>
  ),
);
FilterSelect.displayName = "FilterSelect";
