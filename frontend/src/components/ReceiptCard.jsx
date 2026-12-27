import { Table2, BarChart3 } from "lucide-react";

export default function ReceiptCard({
  id,
  title,
  subtitle,
  takeaway,
  viewMode,
  onToggleView,
  controls,
  children,
  tableContent,
  footnote,
}) {
  return (
    <article
      id={id}
      className="neutral-panel flex min-w-0 scroll-mt-24 flex-col gap-3 rounded-[28px] p-4 sm:p-6"
      aria-labelledby={`${id}-title`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3
            id={`${id}-title`}
            className="font-display text-xl lowercase leading-tight text-text sm:text-2xl"
          >
            {title}
          </h3>
          {subtitle && (
            <p className="mt-0.5 text-xs font-medium lowercase text-muted">{subtitle}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {controls}
          <button
            type="button"
            onClick={() => onToggleView(viewMode === "table" ? "chart" : "table")}
            className="pill-btn min-h-[40px] px-3 text-xs"
            style={{ backgroundColor: "var(--control-bg)", color: "var(--text)" }}
            aria-pressed={viewMode === "table"}
            aria-label={viewMode === "table" ? `show chart for ${title}` : `show table for ${title}`}
          >
            {viewMode === "table" ? (
              <>
                <BarChart3 className="h-3.5 w-3.5" />
                <span>chart</span>
              </>
            ) : (
              <>
                <Table2 className="h-3.5 w-3.5" />
                <span>table</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Computed one-line plain takeaway */}
      <p className="text-sm font-semibold leading-snug text-text">{takeaway}</p>

      <div className="min-w-0">{viewMode === "table" ? tableContent : children}</div>

      {footnote && (
        <p className="text-[11px] font-medium leading-snug text-muted">{footnote}</p>
      )}
    </article>
  );
}
