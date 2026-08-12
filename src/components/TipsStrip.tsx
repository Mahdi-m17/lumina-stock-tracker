"use client";

type Props = {
  onPick: (symbol: string) => void;
};

const TIPS = [
  { title: "Start with names you know", body: "Search Apple, Nike, or Bitcoin — then save favorites.", symbol: "AAPL" },
  { title: "Check the consensus", body: "We blend several feeds so one glitch doesn’t mislead you.", symbol: "SPY" },
  { title: "Peek at the forecast", body: "Use 7-day outlook as a guide, not a guarantee.", symbol: "NVDA" },
  { title: "Set a gentle reminder", body: "Price alerts stay on this device until you clear them.", symbol: "TSLA" },
];

export function TipsStrip({ onPick }: Props) {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {TIPS.map((tip) => (
        <button
          key={tip.title}
          type="button"
          onClick={() => onPick(tip.symbol)}
          className="tip-card text-left"
        >
          <p className="text-sm font-bold text-[var(--ink)]">{tip.title}</p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">{tip.body}</p>
          <p className="mt-3 text-[11px] font-semibold text-[var(--brand)]">Try {tip.symbol} →</p>
        </button>
      ))}
    </div>
  );
}
