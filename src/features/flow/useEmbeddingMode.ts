import { useEffect, useState } from 'react';

import { isEmbeddedFrame } from './embeddedMode';

/**
 * The embedding-mode hook.
 *
 * <p><strong>WHY IT IS A HOOK AND NOT A PLAIN CALL.</strong> The mode is detected from
 * the window, which is a fact about the environment rather than about the render. But the
 * LAYOUT has to change when the mode changes, and a layout that reads the mode during
 * render needs the value in state. So the detection runs once on mount and the result is
 * held in state.
 *
 * <p><strong>WHY THE DETECTION RUNS IN AN EFFECT AND NOT DURING RENDER.</strong> Reading
 * {@code window} during render is a side effect on the render's inputs, and React's
 * strict mode double-invokes the render — so the first render and the second could
 * disagree, and the tree would be built from a value that is not yet settled. The effect
 * runs after the first paint, so the first render is always the same in both modes: the
 * hosted layout, which is the safe default.
 *
 * <p><strong>WHY THE DEFAULT IS "NOT EMBEDDED".</strong> The hosted layout is the one
 * the customer can use with no bank involvement at all, and a mode that failed to detect
 * would strand a bank-embedded customer in a layout built for a full page. The hosted
 * layout is the safer of the two to guess wrong about, because it works everywhere.
 */
export interface UseEmbeddingModeResult {
  /** Whether the app is inside a frame. */
  isEmbedded: boolean;
}

/**
 * Reports whether the app is running inside a frame.
 */
export function useEmbeddingMode(): UseEmbeddingModeResult {
  const [isEmbedded, setIsEmbedded] = useState(false);

  useEffect(() => {
    setIsEmbedded(isEmbeddedFrame());
  }, []);

  return { isEmbedded };
}
