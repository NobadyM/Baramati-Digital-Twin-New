import { Monitor, Moon, Sun } from "lucide-react";

const OPTIONS = [
  { id: "light", label: "light", Icon: Sun },
  { id: "dark", label: "dark", Icon: Moon },
  { id: "auto", label: "auto", Icon: Monitor },
];

export default function ThemeSwitcher({ preference, onChange, compact = false }) {
  return (
    <div
      role="radiogroup"
      aria-label="colour theme"
      className="neutral-panel inline-flex items-center gap-0.5 rounded-full p-1"
    >
      {OPTIONS.map(({ id, label, Icon }) => {
        const active = preference === id;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={`${label} theme`}
            title={`${label} theme`}
            onClick={() => onChange(id)}
            className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center gap-1.5 rounded-full border-0 px-2.5 text-xs font-bold lowercase cursor-pointer transition-colors duration-200"
            style={{
              backgroundColor: active ? "var(--accent)" : "transparent",
              color: active ? "var(--on-accent)" : "var(--muted)",
            }}
          >
            <Icon className="h-4 w-4 shrink-0" />
            {!compact && <span className="hidden xl:inline">{label}</span>}
          </button>
        );
      })}
    </div>
  );
}
