'use client';

import { useEffect } from 'react';

/**
 * Root error boundary. Catches any unhandled error thrown while rendering a
 * page under the root layout — including the Next.js "Failed to find Server
 * Action" deployment-skew crash that a stale tab or a bot can trigger by
 * POSTing a dead Next-Action id (our public forms are fetch() to API routes,
 * not server actions, so such POSTs are never from our own UI). Without this,
 * those bubble to Next's raw 500 page. Segment boundaries (app/mics/error.tsx,
 * app/mics/[id]/error.tsx) still handle their own routes first; this is the
 * catch-all for everything else, the homepage included.
 *
 * Rendered bare (no PageLayout) on purpose: PageLayout pulls in Header/Footer,
 * and importing those into a client boundary is the kind of coupling the other
 * error.tsx files already avoid. The error is logged so a genuine crash stays
 * visible in Vercel logs even though the user only sees a friendly page.
 */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[app] root error boundary caught:', error);
  }, [error]);

  return (
    <div className="flex flex-col items-center justify-center min-h-screen p-8">
      <div className="bg-white rounded-xl shadow-md border border-slate-200 p-8 max-w-[800px] text-center">
        <h1 className="text-7xl bg-gradient-to-r from-blue-400 to-orange-600 inline-block font-bold text-transparent bg-clip-text">
          Oops!
        </h1>
        <h2 className="font-light text-2xl lg:text-4xl md:text-3xl px-2 text-slate-800 mt-4">
          Something went wrong on our end.
        </h2>
        <p className="text-slate-500 mt-4">
          This is usually temporary — try again, or head back home.
        </p>
        <div className="mt-6 flex items-center justify-center gap-5">
          <button
            type="button"
            onClick={reset}
            className="rounded-lg bg-blue-600 px-5 py-2 font-medium text-white hover:bg-blue-700"
          >
            Try again
          </button>
          <a className="text-blue-600 hover:underline" href="/">
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}
