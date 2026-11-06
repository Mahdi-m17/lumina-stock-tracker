"use client";

import { useWorkspace } from "@/components/WorkspaceProvider";

export function DeskShortcuts() {
  const { setCommandOpen } = useWorkspace();

  return (
    <section className="panel p-4">
      <p className="eyebrow">Keys</p>
      <h2 className="brand-display mt-1 text-lg font-semibold">Move faster</h2>
      <ul className="mt-3 space-y-2 text-sm">
        <li className="flex items-center justify-between gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface-strong)] px-3 py-2">
          <span>Jump to a symbol</span>
          <button type="button" className="kbd" onClick={() => setCommandOpen(true)}>
            ⌘K
          </button>
        </li>
      </ul>
    </section>
  );
}
