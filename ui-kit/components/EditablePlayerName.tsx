/* generated from app-platform/ui-kit — edit there and re-sync. */
import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { cx } from '../utils/cx';
import { isImeEnter } from '../utils/keyShortcut';
import { Modal } from './Modal';
import { Button } from './Button';
import { cleanPlayerName } from '../utils/names';

export type PlayerColorOption = string | { value: string; label: string };

export interface EditablePlayerNameProps {
  /** The player's current name. */
  name: string;
  /** Current colour (any CSS colour); omit for games without player colours. */
  color?: string;
  /** Colours to choose from (hex strings or {value, label}); omit or empty for no colour row. */
  colors?: PlayerColorOption[];
  /**
   * Save the edit. Return a message (e.g. "Name already taken") to keep the dialog open and show it; return nothing
   * when it was applied.
   */
  onSave: (next: { name: string; color?: string }) => string | void | undefined;
  /** What the player is called in this game: "player", "team", "family"… (dialog title, labels). Default "player". */
  noun?: string;
  maxLength?: number;
  /** Not editable right now (shown as plain text). */
  disabled?: boolean;
  /** Classes for the name button; keep the game's own text styles here so nothing looks different. */
  className?: string;
  /** What is shown (defaults to the name): e.g. the name with an emoji or a score. */
  children?: ReactNode;
}

const stopTree = (e: { stopPropagation(): void }) => e.stopPropagation();
const stopKeys = (e: { stopPropagation(): void; nativeEvent: Event }) => {
  e.stopPropagation();
  e.nativeEvent.stopPropagation();
};

const optValue = (o: PlayerColorOption) => (typeof o === 'string' ? o : o.value);
const optLabel = (o: PlayerColorOption, i: number) => (typeof o === 'string' ? `Colour ${i + 1}` : o.label);

/**
 * A player's name that the host taps to rename the player or change their colour, at any point in the game
 * (Mohit 2026-12-01: no settings, tap the name). Looks exactly like the text it replaces; the tap opens a small dialog
 * (name field, colour swatches when the game has colours). Enter saves, Escape cancels. The tap never reaches a
 * clickable card around the name (score cards, seats).
 */
export function EditablePlayerName({
  name,
  color,
  colors = [],
  onSave,
  noun = 'player',
  maxLength = 20,
  disabled,
  className,
  children,
}: EditablePlayerNameProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(name);
  const [pick, setPick] = useState(color);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    setDraft(name);
    setPick(color);
    setError('');
  }, [open, name, color]);

  if (disabled) return <span className={className}>{children ?? name}</span>;

  const save = () => {
    // First letter a capital, like every typed name (kit names.ts); a case-only edit still saves the new form.
    const next = cleanPlayerName(draft, maxLength);
    if (!next) { setError(`Enter a name for this ${noun}.`); return; }
    if (next === name && (pick ?? '') === (color ?? '')) { setOpen(false); return; }
    const msg = onSave({ name: next, ...(colors.length ? { color: pick } : {}) });
    if (typeof msg === 'string' && msg) { setError(msg); return; }
    setOpen(false);
  };

  const title = `Edit ${noun}`;
  return (
    <>
      <button
        type="button"
        // The hit area grows past the name (≥ 44 px tall on a one-line name, ≥ 44 px wide on a short one, centred on it)
        // while the name looks the same.
        className={cx("relative cursor-pointer text-left underline-offset-4 decoration-dotted hover:underline focus-visible:underline before:absolute before:-inset-y-3 before:left-1/2 before:-translate-x-1/2 before:w-[max(calc(100%+0.5rem),2.75rem)] before:content-['']", className)}
        aria-label={`${name}: tap to rename${colors.length ? ' or change colour' : ''}`}
        title={`Rename${colors.length ? ' or recolour' : ''}`}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setOpen(true); }}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {children ?? name}
      </button>
      {/* The dialog renders in a portal, but React still bubbles its events through the component tree: stop them
          here so Save, Cancel, a swatch or the backdrop never count as a tap on a card around the name, and keys typed
          in the dialog never reach the game's keyboard shortcuts (window listeners). Escape is handled by the Modal's
          own capture listener first. */}
      <span
        style={{ display: 'contents' }}
        onClick={stopTree}
        onPointerDown={stopTree}
        onMouseDown={stopTree}
        onTouchStart={stopTree}
        onKeyDown={stopKeys}
        onKeyUp={stopKeys}
      >
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={title}
        size="sm"
        mobile="center"
        initialFocusRef={input}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={save}>Save</Button>
          </div>
        }
      >
        <div className="flex flex-col gap-3" onClick={(e) => e.stopPropagation()}>
          <label htmlFor={`${id}-name`} className="sr-only">Name</label>
          <input
            id={`${id}-name`}
            ref={input}
            value={draft}
            maxLength={maxLength}
            autoComplete="off"
            enterKeyHint="done"
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => { setDraft(e.target.value); setError(''); }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !isImeEnter(e)) { e.preventDefault(); save(); } // an IME's Enter picks the word (राहुल), it isn't Save
            }}
            className="h-11 w-full rounded-mg border border-mg-border bg-mg-surface px-3 text-base text-mg-text focus:border-mg-gold focus:outline-none"
          />
          {colors.length > 0 && (
            <div role="radiogroup" aria-label="Colour" className="flex flex-wrap gap-2">
              {colors.map((o, i) => {
                const v = optValue(o);
                const on = (pick ?? '').toLowerCase() === v.toLowerCase();
                return (
                  <button
                    key={v}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    aria-label={optLabel(o, i)}
                    title={optLabel(o, i)}
                    onClick={() => setPick(v)}
                    className={cx('h-11 w-11 rounded-full border-2 transition-transform', on ? 'scale-110 border-mg-text' : 'border-transparent hover:scale-105')}
                    style={{ backgroundColor: v }}
                  />
                );
              })}
            </div>
          )}
          {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}
        </div>
      </Modal>
      </span>
    </>
  );
}
