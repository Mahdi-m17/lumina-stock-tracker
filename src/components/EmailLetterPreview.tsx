export function EmailLetterPreview({
  to,
  subject,
  body,
}: {
  to: string;
  subject: string;
  body: string;
}) {
  return (
    <div className="letter-card">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-2.5">
        <p className="eyebrow">Letter preview</p>
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--muted)]">
          Mail app draft
        </p>
      </div>
      <dl className="letter-meta">
        <div>
          <dt>To</dt>
          <dd>{to || "Add a destination address"}</dd>
        </div>
        <div>
          <dt>Subject</dt>
          <dd>{subject}</dd>
        </div>
      </dl>
      <pre className="letter-body">{body}</pre>
    </div>
  );
}
