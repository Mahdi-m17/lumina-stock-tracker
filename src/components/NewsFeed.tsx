"use client";

import type { NewsItem } from "@/lib/types";
import { formatDate } from "@/lib/format";
import { safeHttpUrl } from "@/lib/security";

type Props = {
  news: NewsItem[];
  loading?: boolean;
};

export function NewsFeed({ news, loading }: Props) {
  return (
    <div className="panel p-4 sm:p-5">
      <p className="eyebrow">Coverage</p>
      <h3 className="brand-display mt-1 text-xl font-semibold">Signal desk</h3>
      <p className="mt-1 text-sm text-[var(--muted)]">Headlines from market news sources.</p>

      {loading && <p className="mt-5 text-sm text-[var(--muted)]">Gathering coverage…</p>}

      {!loading && news.length === 0 && (
        <p className="mt-5 text-sm text-[var(--muted)]">No recent headlines for this symbol.</p>
      )}

      <ul className="mt-5">
        {news.map((n) => {
          const href = safeHttpUrl(n.url);
          if (!href) return null;
          return (
          <li
            key={`${href}-${n.title}`}
            className="border-t border-[var(--line)] py-4 first:border-0 first:pt-0"
          >
            <a href={href} target="_blank" rel="noopener noreferrer" className="group block">
              <p className="font-semibold leading-snug transition group-hover:text-[var(--emerald-deep)]">
                {n.title}
              </p>
              <p className="mt-1.5 text-xs text-[var(--muted)]">
                {n.source} · {formatDate(n.publishedAt)}
              </p>
            </a>
          </li>
          );
        })}
      </ul>
    </div>
  );
}
