"use client";

import { useEffect, useState } from "react";
import { useWorkspace } from "@/components/WorkspaceProvider";

type Props = {
  symbol: string;
};

export function StockNotes({ symbol }: Props) {
  const { getNote, saveNote } = useWorkspace();
  const [value, setValue] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setValue(getNote(symbol));
    setSaved(false);
  }, [symbol, getNote]);

  const onSave = () => {
    saveNote(symbol, value);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1600);
  };

  return (
    <div className="panel p-5">
      <p className="eyebrow">Desk notes</p>
      <h3 className="brand-display mt-1 text-xl font-semibold">Your notes on {symbol}</h3>
      <p className="mt-1 text-sm text-[var(--muted)]">
        Capture thesis, levels, or questions. Saved in this browser.
      </p>
      <label htmlFor={`stock-notes-${symbol}`} className="sr-only">
        Your notes on {symbol}
      </label>
      <textarea
        id={`stock-notes-${symbol}`}
        className="field mt-4"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="e.g. Watching breakout above 180 · earnings next week…"
        aria-label={`Your notes on ${symbol}`}
      />
      <div className="mt-3 flex items-center gap-3">
        <button type="button" className="btn-primary" onClick={onSave} aria-label={`Save note for ${symbol}`}>
          Save note
        </button>
        {saved && <span className="text-sm font-semibold text-[var(--emerald-deep)]" role="status" aria-live="polite">Saved</span>}
      </div>
    </div>
  );
}
