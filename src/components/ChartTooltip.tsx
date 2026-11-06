"use client";

type PayloadItem = {
  name?: string;
  value?: number | string;
  color?: string;
};

type Props = {
  active?: boolean;
  label?: string | number;
  payload?: PayloadItem[];
  tone?: "hero" | "page";
};

export function ChartTooltip({ active, label, payload }: Props) {
  if (!active || !payload?.length) return null;

  return (
    <div className="min-w-[7.5rem] rounded-xl border border-[var(--chart-tooltip-border)] bg-[var(--chart-tooltip-bg)] px-3 py-2 text-xs text-[var(--ink)] shadow-lg">
      {label != null && label !== "" && (
        <p className="mb-1 font-semibold text-[var(--muted)]">{label}</p>
      )}
      <ul className="space-y-0.5">
        {payload.map((item, i) => (
          <li key={`${item.name}-${i}`} className="flex items-center justify-between gap-3">
            <span className="text-[var(--muted)]">{item.name}</span>
            <span className="tabular font-semibold text-[var(--ink)]">{item.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
