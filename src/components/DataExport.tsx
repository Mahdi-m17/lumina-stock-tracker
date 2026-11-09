"use client";

import { useState } from "react";
import { downloadArchive, EXPORT_FORMATS, type DeskArchive, type ExportFormat } from "@/lib/desk-export";

type Props = {
  archive: DeskArchive | null;
  username: string;
};

export function DataExport({ archive, username }: Props) {
  const [format, setFormat] = useState<ExportFormat>("pdf");

  return (
    <div className="export-bar">
      <label htmlFor="export-format-select" className="export-format">
        <span className="sr-only">Download format</span>
        <select
          id="export-format-select"
          className="field !min-h-10 !py-2 !pr-8"
          value={format}
          onChange={(e) => setFormat(e.target.value as ExportFormat)}
          aria-label="Download format"
        >
          {EXPORT_FORMATS.map((item) => (
            <option key={item.id} value={item.id}>
              {item.label}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className="btn-ghost"
        onClick={() => {
          if (!archive) return;
          downloadArchive(archive, format, username);
        }}
      >
        Download data
      </button>
    </div>
  );
}
