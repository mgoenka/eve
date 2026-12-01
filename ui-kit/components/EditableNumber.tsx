import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { cx } from '../utils/cx';

/**
 * The number between − and + in a stepper: it reads as plain text and can be tapped to type a value
 * (phones get the number pad). Enter or leaving the field keeps the value, clamped to min…max and to whole
 * numbers; Escape (or an empty field) puts the old value back. Arrow up/down step by 1 like the buttons.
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
  const [draft, setDraft] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);
  const editing = draft !== null;

  useEffect(() => {
    if (!editing) return;
    ref.current?.select();
  }, [editing]);

  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v)));
  const commit = () => {
    if (draft === null) return;
    const t = draft.replace(/[^\d.-]/g, '');
    setDraft(null);
    if (t === '' || t === '-' || !Number.isFinite(Number(t))) return;
    const v = clamp(Number(t));
    if (v !== value) onChange(v);
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') { e.preventDefault(); commit(); ref.current?.blur(); }
    else if (e.key === 'Escape') { e.preventDefault(); setDraft(null); ref.current?.blur(); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const base = draft !== null && draft.trim() !== '' && Number.isFinite(Number(draft)) ? Number(draft) : value;
      setDraft(String(clamp(base + (e.key === 'ArrowUp' ? 1 : -1))));
    }
  };

  return (
    <input
      ref={ref}
      type="text"
      inputMode={min < 0 ? 'text' : 'numeric'}
      pattern={min < 0 ? undefined : '[0-9]*'}
      aria-label={label}
      title={`Tap to type ${label.toLowerCase()}`}
      disabled={disabled}
      value={editing ? draft : format ? format(value) : String(value)}
      onFocus={() => setDraft(String(value))}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={onKey}
      size={Math.max(1, String(max).length)}
      className={cx(
        'bg-transparent text-center tabular-nums outline-none rounded-md cursor-text border border-transparent',
        'hover:border-mg-border focus:border-mg-gold/60 focus:bg-mg-surface',
        disabled && 'cursor-default opacity-60',
        className,
      )}
      style={style}
    />
  );
}
