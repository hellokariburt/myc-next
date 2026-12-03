/**
 * When Neon is unavailable, the anonymous write endpoints (report a mic, submit
 * a mic) must NOT 500 in the user's face — that exact failure is what pushed
 * venue owners to email instead of using the site. So on a DB write failure the
 * caller logs the payload here with a greppable marker and returns a soft
 * success: the submission survives in the Vercel logs and can be replayed, and
 * the user sees "received" rather than an error.
 *
 * This is a stopgap, not durable storage. A proper durable sink (email intake,
 * Vercel Blob, a queue) can replace the log line without changing callers.
 */
export function logWriteFallback(kind: string, payload: unknown): void {
  try {
    console.error(`[WRITE_FALLBACK] ${kind} (DB unavailable):`, JSON.stringify(payload));
  } catch {
    console.error(`[WRITE_FALLBACK] ${kind} (DB unavailable): <unserializable payload>`);
  }
}
