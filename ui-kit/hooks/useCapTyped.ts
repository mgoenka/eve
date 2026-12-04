/* generated from app-platform/ui-kit — edit there and re-sync. */
import { useCallback, useRef } from 'react';
import { capTyped } from '../utils/names';

/**
 * For a name field's onChange: `const cap = useCapTyped(); onChange={(e) => setName(cap(e.target.value))}`.
 * Same as capFirst(e.target.value) ("asha" → "Asha" while typing), except names with an inner capital can be typed
 * ("iPhone", "eBay"): capFirst alone turned the first key "i" into "I", so they came out "IPhone".
 */
export function useCapTyped(): (value: string) => string {
  const memo = useRef<{ capped?: string }>({});
  return useCallback((value: string) => capTyped(value, memo.current), []);
}
