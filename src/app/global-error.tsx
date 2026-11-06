"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      console.error("Lumina unhandled root error:", error);
    }
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          padding: "2rem",
          fontFamily:
            "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
          background: "#0c0e14",
          color: "#f3f4f6",
          display: "flex",
          minHeight: "100vh",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            maxWidth: "460px",
            width: "100%",
            padding: "2rem",
            background: "#161922",
            borderRadius: "12px",
            border: "1px solid #2d3345",
            boxShadow: "0 20px 25px -5px rgba(0, 0, 0, 0.5)",
          }}
        >
          <p
            style={{
              textTransform: "uppercase",
              letterSpacing: "0.1em",
              fontSize: "0.75rem",
              color: "#9ca3af",
              margin: 0,
              fontWeight: 600,
            }}
          >
            System Error
          </p>
          <h1 style={{ fontSize: "1.5rem", margin: "0.75rem 0 1rem", color: "#ffffff" }}>
            Service Temporarily Unavailable
          </h1>
          <p style={{ fontSize: "0.875rem", color: "#9ca3af", lineHeight: "1.6" }}>
            An unexpected error occurred while rendering the page. No sensitive system information is exposed.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            style={{
              marginTop: "1.5rem",
              background: "#2563eb",
              color: "#ffffff",
              border: "none",
              borderRadius: "8px",
              padding: "0.625rem 1.25rem",
              fontSize: "0.875rem",
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
