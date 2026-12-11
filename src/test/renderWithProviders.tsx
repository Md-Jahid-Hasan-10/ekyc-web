import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, type RenderOptions, type RenderResult } from '@testing-library/react';
import { I18nProvider, type Locale } from '@/i18n';
import type { ReactElement, ReactNode } from 'react';

/**
 * The test harness for components that use react-query.
 *
 * <p><strong>WHY THIS EXISTS.</strong> The customer-flow tests render components that do not
 * fetch anything, so they never needed a query client. The admin console's panels do fetch,
 * and a panel rendered without a {@link QueryClientProvider} throws
 * "No QueryClient set" — so a test for those panels needs one, and needs it configured the
 * way the APP configures it rather than the way a default does.
 *
 * <p><strong>WHY THE RETRIES ARE OFF.</strong> React Query retries a failed query three
 * times by default, with a backoff. In a test that is three extra fetch calls and three
 * extra timers before the assertion runs — slow, and it makes the recorded calls include
 * attempts the test never asked for. So retries are off, and the test sees exactly the
 * calls it made.
 *
 * <p><strong>WHY THE CLIENT IS PER-RENDER.</strong> A shared client would carry one test's
 * cache into the next test, so a query that succeeded in one test would be answered from
 * the cache in the next and its fetch would never happen. A fresh client per render makes
 * each test independent.
 */
export function createTestQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

/**
 * Renders a component with the i18n provider and a query client.
 *
 * @param ui the component tree
 * @param options the render options, plus the locale to render in
 */
export function renderWithProviders(
  ui: ReactElement,
  options: { locale?: Locale } & Omit<RenderOptions, 'wrapper'> = {},
): RenderResult {
  const { locale = 'en', ...renderOptions } = options;
  const queryClient = createTestQueryClient();

  const wrapper = ({ children }: { children: ReactNode }): ReactElement => (
    <QueryClientProvider client={queryClient}>
      <I18nProvider initialLocale={locale}>{children}</I18nProvider>
    </QueryClientProvider>
  );

  return render(ui, { ...renderOptions, wrapper });
}
