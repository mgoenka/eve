import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { cx } from '../utils/cx';
import { isImeEnter } from '../utils/keyShortcut';
import { createNumberDraft, draftOwnsEscape, parseTypedNumber } from '../utils/typedNumber';

/**
 * The number between − and + in a stepper: it reads as plain text and can be tapped to type a value
 * (phones get the number pad). Enter or leaving the field keeps the value, clamped to min…max and to whole
 * numbers, and onChange runs once; Escape (or an empty field) puts the old value back. Arrow up/down step by 1
 * like the buttons. Pasted text keeps its first number ("Ɱ500" → 500, "1,000" → 1000).
 *
 *   <button>−</button> <EditableNumber value={n} min={2} max={8} onChange={setN} label="Players" /> <button>+</button>
 */
export function EditableNumber({
  value,
  onChange,
  min = 0,
  max = 999,
  label,
  className,
  style,
  format,
  disabled,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  /** What the number is (screen readers hear "Players, 4"). */
  label: string;
  className?: string;
  style?: CSSProperties;
  /** How the number reads when not being typed (e.g. "Ɱ500"); typing always uses the plain number. */
  format?: (v: number) => string;
  disabled?: boolean;
}) {
  const [draft, setDraftState] = useState<string | null>(null);
  // The draft is also kept outside React state: the blur that follows Enter or Escape runs before React has
  // re-rendered, so it would see the old draft and commit again (twice on Enter, the typed value on Escape).
  const live = useRef(createNumberDraft()).current;
  const ref = useRef<HTMLInputElement>(null);
  const editing = draft !== null;
  const setDraft = (v: string | null) => { if (v === null) live.cancel(); else live.set(v); setDraftState(v); };

  useEffect(() => {
    if (!editing) return;
    ref.current?.select();
  }, [editing]);

  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v)));
  const commit = () => {
    const typed = live.take();
    setDraftState(null);
    if (typed === null) return;
    const v = parseTypedNumber(typed, min, max);
    if (v !== null && v !== value) onChange(v);
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') { if (isImeEnter(e)) return; e.preventDefault(); commit(); ref.current?.blur(); }
    else if (e.key === 'Escape') { e.preventDefault(); setDraft(null); ref.current?.blur(); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const typed = live.get();
      const base = typed !== null ? parseTypedNumber(typed, min, max) ?? value : value;
      setDraft(String(clamp(base + (e.key === 'ArrowUp' ? 1 : -1))));
    }
  };

  const shown = format ? format(value) : String(value);
  return (
    <>
    <input
      ref={ref}
      type="text"
      inputMode={min < 0 ? 'text' : 'numeric'}
      pattern={min < 0 ? undefined : '[0-9]*'}
      aria-label={label}
      title={`Tap to type ${label.toLowerCase()}`}
      disabled={disabled}
      value={editing ? draft : shown}
      onFocus={() => setDraft(String(value))}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={onKey}
      // Escape is this field's only while something new is typed (it puts the old number back); with nothing changed,
      // the dialog it sits in gets it and closes (a dialog whose first field is a number took two Escapes).
      data-mg-own-escape={draftOwnsEscape(draft, value) ? '' : undefined}
      size={Math.max(1, String(max).length)}
      className={cx(
        'bg-transparent text-center tabular-nums outline-none rounded-md cursor-text border border-transparent',
        'hover:border-mg-border focus:border-mg-gold/60 focus:bg-mg-surface',
        // outline-none drops the kit's gold focus ring: put one back (a box-shadow ring) so Tab shows where it is.
        'focus-visible:border-mg-gold focus-visible:ring-2 focus-visible:ring-mg-gold/70',
        // A 44 px target on touch screens (an input can't take a ::before hit area); mouse and TV keep their size.
        'pointer-coarse:min-h-11 pointer-coarse:min-w-11',
        disabled && 'cursor-default opacity-60',
        className,
      )}
      style={style}
    />
    {/* The − and + buttons change the value without moving focus here: screen readers hear the new value. */}
    <span className="sr-only" aria-live="polite">{`${label} ${shown}`}</span>
    </>
  );
}
