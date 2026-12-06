'use client';

import { useEffect } from 'react';

/**
 * Last-resort boundary: catches errors thrown by the root layout itself, which
 * app/error.tsx cannot (error.tsx renders *inside* the root layout). When this
 * fires it replaces the root layout entirely, so it must render its own
 * <html>/<body>, and globals.css / Tailwind are not loaded here — hence the
 * inline styles. In practice this almost never triggers; app/error.tsx handles
 * the common page-level crashes. The error is still logged for visibility.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[app] global error boundary caught:', error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '2rem',
          fontFamily:
            '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
          color: '#1e293b',
          background: '#f8fafc',
        }}
      >
        <div style={{ maxWidth: '640px', textAlign: 'center' }}>
          <h1 style={{ fontSize: '2rem', fontWeight: 700, margin: '0 0 0.75rem' }}>Oops!</h1>
          <p style={{ color: '#64748b', margin: '0 0 1.5rem' }}>
            Something went wrong on our end. This is usually temporary.
          </p>
          <div
            style={{
              display: 'flex',
              gap: '1.25rem',
              justifyContent: 'center',
              alignItems: 'center',
            }}
          >
            <button
              type="button"
              onClick={reset}
              style={{
                border: 0,
                borderRadius: '0.5rem',
                background: '#2563eb',
                color: '#fff',
                fontWeight: 500,
                padding: '0.5rem 1.25rem',
                cursor: 'pointer',
              }}
            >
              Try again
            </button>
            <a href="/" style={{ color: '#2563eb', textDecoration: 'none' }}>
              Go home
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
