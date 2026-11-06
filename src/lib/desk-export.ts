/** Build downloadable copies of a signed-in desk (JSON, CSV, TXT, PDF). */

export type DeskArchive = {
  exportedAt?: string;
  user?: {
    name?: string;
    username?: string;
    email?: string;
    role?: string;
    createdAt?: string;
    authProvider?: string;
  };
  favorites?: string[];
  tracked?: string[];
  alerts?: Array<Record<string, unknown>>;
  prefs?: Record<string, unknown>;
  notifications?: Array<Record<string, unknown>>;
  notes?: Record<string, string>;
  recents?: string[];
  paper?: unknown;
  dashboard?: unknown;
};

export type ExportFormat = "json" | "csv" | "txt" | "pdf";

export const EXPORT_FORMATS: { id: ExportFormat; label: string; ext: string }[] = [
  { id: "json", label: "JSON", ext: "json" },
  { id: "csv", label: "CSV", ext: "csv" },
  { id: "txt", label: "Text", ext: "txt" },
  { id: "pdf", label: "PDF", ext: "pdf" },
];

function asList(value: unknown) {
  return Array.isArray(value) ? value.map((item) => String(item)) : [];
}

function csvCell(value: unknown) {
  const text = value == null ? "" : String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

export function archiveToCsv(archive: DeskArchive) {
  const rows: string[][] = [["section", "key", "value"]];
  const user = archive.user ?? {};
  rows.push(["account", "exportedAt", archive.exportedAt ?? ""]);
  rows.push(["account", "name", user.name ?? ""]);
  rows.push(["account", "username", user.username ?? ""]);
  rows.push(["account", "email", user.email ?? ""]);
  rows.push(["account", "role", user.role ?? ""]);
  rows.push(["account", "createdAt", user.createdAt ?? ""]);
  rows.push(["account", "authProvider", user.authProvider ?? ""]);
  for (const [i, symbol] of asList(archive.favorites).entries()) {
    rows.push(["favorites", String(i + 1), symbol]);
  }
  for (const [i, symbol] of asList(archive.tracked).entries()) {
    rows.push(["watching", String(i + 1), symbol]);
  }
  for (const [i, symbol] of asList(archive.recents).entries()) {
    rows.push(["recents", String(i + 1), symbol]);
  }
  for (const [i, alert] of (archive.alerts ?? []).entries()) {
    rows.push(["alerts", String(i + 1), JSON.stringify(alert)]);
  }
  for (const [key, value] of Object.entries(archive.prefs ?? {})) {
    rows.push(["prefs", key, typeof value === "string" ? value : JSON.stringify(value)]);
  }
  for (const [symbol, note] of Object.entries(archive.notes ?? {})) {
    rows.push(["notes", symbol, note]);
  }
  for (const [i, notice] of (archive.notifications ?? []).entries()) {
    rows.push([
      "inbox",
      String(i + 1),
      `${notice.title ?? ""} — ${notice.body ?? ""}`.trim(),
    ]);
  }
  if (archive.paper) rows.push(["paper", "account", JSON.stringify(archive.paper)]);
  if (archive.dashboard) rows.push(["dashboard", "layout", JSON.stringify(archive.dashboard)]);
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

export function archiveToLines(archive: DeskArchive) {
  const user = archive.user ?? {};
  const lines: string[] = [
    "Lumina desk export",
    `Exported ${archive.exportedAt ?? new Date().toISOString()}`,
    "",
    "Account",
    `Name: ${user.name ?? ""}`,
    `Username: @${user.username ?? ""}`,
    `Email: ${user.email ?? ""}`,
    `Role: ${user.role ?? ""}`,
    `Signed up: ${user.createdAt ?? ""}`,
    `Sign-in: ${user.authProvider ?? ""}`,
    "",
    `Favorites: ${asList(archive.favorites).join(", ") || "(none)"}`,
    `Watching: ${asList(archive.tracked).join(", ") || "(none)"}`,
    `Recently viewed: ${asList(archive.recents).join(", ") || "(none)"}`,
    "",
    "Alerts",
  ];
  const alerts = archive.alerts ?? [];
  if (!alerts.length) lines.push("(none)");
  for (const alert of alerts) {
    lines.push(
      `- ${String(alert.symbol ?? "alert")} ${String(alert.type ?? "")} ${String(alert.target ?? "")}`.trim(),
    );
  }
  lines.push("", "Inbox");
  const notices = archive.notifications ?? [];
  if (!notices.length) lines.push("(none)");
  for (const notice of notices.slice(0, 40)) {
    lines.push(`- ${String(notice.title ?? "Notice")}`);
    const body = String(notice.body ?? "").replace(/\s+/g, " ").trim();
    if (body) lines.push(`  ${body.slice(0, 220)}`);
  }
  const notes = Object.entries(archive.notes ?? {});
  lines.push("", "Notes");
  if (!notes.length) lines.push("(none)");
  for (const [symbol, note] of notes) {
    lines.push(`- ${symbol}: ${note.replace(/\s+/g, " ").trim().slice(0, 240)}`);
  }
  if (archive.prefs) {
    lines.push("", "Preferences");
    for (const [key, value] of Object.entries(archive.prefs)) {
      lines.push(`- ${key}: ${typeof value === "string" ? value : JSON.stringify(value)}`);
    }
  }
  if (archive.paper) {
    lines.push("", "Paper trading", JSON.stringify(archive.paper, null, 2));
  }
  return lines;
}

function pdfEscape(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function toPdfLatin(value: string) {
  return [...value]
    .map((ch) => {
      const code = ch.charCodeAt(0);
      if (code === 9) return " ";
      if (code === 10 || code === 13) return ch;
      if (code === 8211 || code === 8212) return "-";
      if (code === 8216 || code === 8217) return "'";
      if (code === 8220 || code === 8221) return '"';
      if (code < 32 || code > 126) return code < 256 ? ch : "?";
      return ch;
    })
    .join("");
}

function wrapLine(line: string, width = 92) {
  const text = toPdfLatin(line);
  if (text.length <= width) return [text || " "];
  const out: string[] = [];
  let rest = text;
  while (rest.length > width) {
    let cut = rest.lastIndexOf(" ", width);
    if (cut < width / 2) cut = width;
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut).trimStart();
  }
  if (rest) out.push(rest);
  return out;
}

export function archiveToPdf(archive: DeskArchive) {
  const wrapped = archiveToLines(archive).flatMap((line) => wrapLine(line));
  const perPage = 48;
  const pages: string[][] = [];
  for (let i = 0; i < wrapped.length; i += perPage) {
    pages.push(wrapped.slice(i, i + perPage));
  }
  if (!pages.length) pages.push(["(empty export)"]);

  const pageCount = pages.length;
  const fontId = 3 + pageCount * 2;
  const ordered: string[] = new Array(fontId);
  const pageIds = pages.map((_, i) => 3 + i * 2);
  ordered[0] = "<< /Type /Catalog /Pages 2 0 R >>";
  ordered[1] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pageCount} >>`;
  for (let i = 0; i < pageCount; i++) {
    const pageId = pageIds[i];
    const contentId = pageId + 1;
    const commands = [
      "BT",
      "/F1 11 Tf",
      "14 TL",
      "54 742 Td",
      ...pages[i].map((line, idx) => `${idx === 0 ? "" : "T* "}(${pdfEscape(line)}) Tj`),
      "ET",
    ].join("\n");
    ordered[pageId - 1] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents ${contentId} 0 R /Resources << /Font << /F1 ${fontId} 0 R >> >> >>`;
    ordered[contentId - 1] = `<< /Length ${commands.length} >>\nstream\n${commands}\nendstream`;
  }
  ordered[fontId - 1] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";

  let body = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (let i = 0; i < ordered.length; i++) {
    offsets.push(body.length);
    body += `${i + 1} 0 obj\n${ordered[i]}\nendobj\n`;
  }
  const xref = body.length;
  let xrefTable = `xref\n0 ${ordered.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    xrefTable += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  body += xrefTable;
  body += `trailer\n<< /Size ${ordered.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([body], { type: "application/pdf" });
}

export function blobForFormat(archive: DeskArchive, format: ExportFormat) {
  if (format === "json") {
    return new Blob([JSON.stringify(archive, null, 2)], { type: "application/json" });
  }
  if (format === "csv") {
    return new Blob([archiveToCsv(archive)], { type: "text/csv;charset=utf-8" });
  }
  if (format === "txt") {
    return new Blob([archiveToLines(archive).join("\n")], { type: "text/plain;charset=utf-8" });
  }
  return archiveToPdf(archive);
}

export function downloadArchive(archive: DeskArchive, format: ExportFormat, username: string) {
  const spec = EXPORT_FORMATS.find((item) => item.id === format) ?? EXPORT_FORMATS[0];
  const blob = blobForFormat(archive, spec.id);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `lumina-${username || "desk"}-data.${spec.ext}`;
  a.click();
  URL.revokeObjectURL(url);
}
