import { useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

/** Collapsed-by-default detail: smooth height (grid rows), rotating chevron, instant under reduced motion. */
export default function Expander({ label, children, className = "", testId, defaultOpen = false }: { label: string; children: ReactNode; className?: string; testId?: string; /** Starts expanded (the first service on the price step). */ defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div className={`tidy-expander ${open ? "is-open" : ""} ${className}`} data-testid={testId}>
      <button type="button" className="tidy-expander-trigger" aria-expanded={open} aria-controls={id} onClick={() => setOpen(v => !v)}>
        <span>{label}</span><ChevronDown aria-hidden="true" />
      </button>
      <div id={id} className="tidy-expander-panel" role="region" aria-label={label} aria-hidden={!open} {...((open ? {} : { inert: "" }) as object)}>
        <div>{children}</div>
      </div>
    </div>
  );
}
