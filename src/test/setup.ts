import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import { clearTokens } from '@/api/client';

/**
 * The test setup.
 *
 * <p><strong>Why the tokens are cleared after every test.</strong> The session token and
 * the staff token live in module-level variables, which survive across tests in the same
 * file. A test that signs in and does not clean up leaves a token in memory, and the next
 * test that makes an API call would send it — so a test could pass for the wrong reason, or
 * fail depending on the order it ran in. Clearing between tests makes each one
 * independent, which is the only way an order-dependent failure is visible.
 *
 * <p>The clearing also exercises the real teardown path rather than a test-only one. If
 * {@code clearTokens} stopped working, a test would notice.
 */
beforeEach(() => {
  clearTokens();
});

afterEach(() => {
  cleanup();
  clearTokens();
});
