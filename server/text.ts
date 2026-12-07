/**
 * Model text capped to `max` characters, cut after the last full sentence that fits (else the last word), so
 * what Eve says aloud (the voice route reads at most 1500 characters) is the same as what the page shows.
 */
export function capAtSentence(text: string, max: number): string {
  const t = text.trim();
  if (t.length <= max) return t;
  const head = t.slice(0, max);
  const end = Math.max(head.lastIndexOf('. '), head.lastIndexOf('! '), head.lastIndexOf('? '), head.lastIndexOf('.\n'));
  if (end >= max * 0.5) return head.slice(0, end + 1).trim();
  const space = head.lastIndexOf(' ');
  return (space > 0 ? head.slice(0, space) : head).trim() + '…';
}
