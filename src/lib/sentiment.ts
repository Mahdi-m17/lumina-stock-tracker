import type { NewsItem, NewsSentiment } from "@/lib/types";

const POSITIVE = [
  "surge",
  "soar",
  "rally",
  "beat",
  "beats",
  "growth",
  "record",
  "upgrade",
  "bullish",
  "gain",
  "gains",
  "profit",
  "strong",
  "outperform",
  "breakthrough",
  "partner",
  "expansion",
  "optimistic",
  "high",
  "jump",
  "rise",
  "rises",
];

const NEGATIVE = [
  "fall",
  "falls",
  "drop",
  "drops",
  "plunge",
  "miss",
  "misses",
  "cut",
  "downgrade",
  "bearish",
  "loss",
  "losses",
  "weak",
  "lawsuit",
  "probe",
  "fraud",
  "crash",
  "fear",
  "risk",
  "warning",
  "decline",
  "slump",
  "layoff",
];

function scoreText(text: string): number {
  const t = text.toLowerCase();
  let score = 0;
  for (const w of POSITIVE) {
    if (t.includes(w)) score += 1;
  }
  for (const w of NEGATIVE) {
    if (t.includes(w)) score -= 1;
  }
  return score;
}

/** Lightweight headline sentiment for educational alerts (not a research model). */
export function analyzeNewsSentiment(news: NewsItem[]): NewsSentiment {
  if (!news.length) {
    return { score: 50, label: "neutral", positive: 0, negative: 0, sample: [] };
  }

  let positive = 0;
  let negative = 0;
  const samples: string[] = [];

  for (const item of news.slice(0, 12)) {
    const s = scoreText(`${item.title} ${item.summary}`);
    if (s > 0) {
      positive += 1;
      if (samples.length < 3) samples.push(item.title);
    } else if (s < 0) {
      negative += 1;
      if (samples.length < 3) samples.push(item.title);
    }
  }

  const total = Math.max(positive + negative, 1);
  const raw = ((positive - negative) / total + 1) / 2; // 0..1
  const score = Math.round(raw * 100);
  const label = score >= 62 ? "bullish" : score <= 38 ? "bearish" : "neutral";

  return { score, label, positive, negative, sample: samples };
}
