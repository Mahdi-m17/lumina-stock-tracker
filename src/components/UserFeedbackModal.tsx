"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";

type Props = {
  isOpen: boolean;
  onClose: () => void;
};

export function UserFeedbackModal({ isOpen, onClose }: Props) {
  const pathname = usePathname();
  const [rating, setRating] = useState(5);
  const [category, setCategory] = useState("feature");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) {
      setError("Please write a short note before sending.");
      return;
    }

    setSending(true);
    setError(null);

    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rating,
          category,
          message: message.trim(),
          pageUrl: pathname,
        }),
      });

      if (!res.ok) throw new Error("Could not send feedback. Please try again.");
      setSubmitted(true);
      setTimeout(() => {
        setSubmitted(false);
        setMessage("");
        onClose();
      }, 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed");
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[var(--scrim)] backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="feedback-modal-title"
    >
      <div className="panel w-full max-w-md p-6 space-y-4 bg-[var(--surface-strong)] border border-[var(--line-strong)]">
        <div className="flex items-center justify-between">
          <h3 id="feedback-modal-title" className="text-lg font-bold text-[var(--ink)]">
            Send Feedback & Ideas 💬
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="btn-ghost text-xs p-1"
            aria-label="Close feedback dialog"
          >
            ✕
          </button>
        </div>

        {submitted ? (
          <div className="p-6 text-center space-y-2">
            <span className="text-3xl">🎉</span>
            <p className="text-base font-bold text-[var(--ink)]">Thank you for helping us improve Lumina!</p>
            <p className="text-xs text-[var(--muted)]">Our product team reviews every submission.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5 text-sm">
            {/* Rating */}
            <div className="space-y-1">
              <label htmlFor="feedback-rating" className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                Experience Rating (1–5 Stars)
              </label>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    id={star === 1 ? "feedback-rating" : undefined}
                    type="button"
                    onClick={() => setRating(star)}
                    className={`flex-1 py-1.5 rounded-lg border text-sm font-bold transition-all ${
                      rating >= star
                        ? "border-[var(--gold)] bg-[var(--gold-soft)] text-[var(--gold)]"
                        : "border-[var(--line)] text-[var(--muted)]"
                    }`}
                    aria-label={`Rate ${star} star`}
                  >
                    ★ {star}
                  </button>
                ))}
              </div>
            </div>

            {/* Category */}
            <div className="space-y-1">
              <label htmlFor="feedback-category" className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                Feedback Category
              </label>
              <select
                id="feedback-category"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full p-2.5 rounded-lg bg-[var(--field-bg)] border border-[var(--line)] text-sm"
              >
                <option value="feature">💡 Feature Suggestion</option>
                <option value="bug">🐛 Bug Report</option>
                <option value="prediction">🤖 Prediction Model Feedback</option>
                <option value="general">✨ General Experience</option>
              </select>
            </div>

            {/* Message */}
            <div className="space-y-1">
              <label htmlFor="feedback-message" className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">
                Your Note or Suggestion
              </label>
              <textarea
                id="feedback-message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="What can we do to make Lumina better for your trading or investing?"
                rows={3}
                className="w-full p-2.5 rounded-lg bg-[var(--field-bg)] border border-[var(--line)] text-sm"
                required
              />
            </div>

            {error && (
              <p className="text-xs font-bold text-[var(--coral)]" role="alert">
                {error}
              </p>
            )}

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="btn-ghost flex-1 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={sending}
                className="btn-primary flex-1 py-2 text-xs font-bold"
              >
                {sending ? "Sending…" : "Submit Feedback"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
