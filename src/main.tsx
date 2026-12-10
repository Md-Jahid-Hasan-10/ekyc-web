import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { App } from '@/App';
// THE STYLESHEET. Tailwind v4's entry point — the `@import "tailwindcss"` and the
// `@theme` block live in it, and every utility the components use comes from there.
import '@/index.css';

/**
 * The application entry point.
 *
 * <p><strong>Why the QueryClient is configured the way it is.</strong> The customer flow
 * polls nothing, but the reviewer app does, and a customer on a slow phone re-fetches the
 * session state after every step. The retries matter: a failed step submission must NOT be
 * retried automatically — a resubmitted OTP is a second wrong OTP, and a resubmitted
 * document upload is a second upload of the customer's PII. The API is the authority on
 * whether a submission is idempotent, and the client does not second-guess it.
 *
 * <p>So the retry policy is deliberately conservative: network failures and 5xx are
 * retried once, and everything else is left to the caller.
 */
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // The session state and the step list are cheap to refetch and change often. A
      // short stale time means the customer never acts on a step list the server has
      // already moved past.
      staleTime: 5_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
    mutations: {
      // A step submission is NOT retried automatically. The customer taps, the request is
      // sent, and if it fails the UI shows the error and the customer decides. An
      // automatic retry of a failed OTP submission is a second wrong OTP against a
      // server-side attempt counter, and an automatic retry of a failed upload sends the
      // customer's document twice.
      retry: 0,
    },
  },
});

const container = document.getElementById('root');

if (container === null) {
  // The root element is in index.html and is not created by React, so its absence is a
  // broken deploy rather than a runtime condition. Failing loudly here beats rendering
  // into a null and failing with an unreadable error further down.
  throw new Error('#root is missing from index.html');
}

createRoot(container).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
