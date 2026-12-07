import { useEffect, useState } from 'react';
import type { InputHTMLAttributes } from 'react';
import { settledNumber, typedNumber } from '../lib/numberField';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'min' | 'max'> & {
  value: number;
  onValue: (n: number) => void;
  min: number;
  max: number;
};

/**
 * A number input that can be emptied while a new value is typed (the old onChange put the fallback straight
 * back, so clearing "2" and typing 4 gave 14), keeps the value inside [min, max], and settles when left.
 */
export function NumberField({ value, onValue, min, max, onBlur, ...rest }: Props) {
  const [text, setText] = useState(String(value));
  // A value set from elsewhere (a sample chip, Eve's voice, a reopened evening) shows up in the field.
  useEffect(() => {
    setText((cur) => (typedNumber(cur, min, max) === value ? cur : String(value)));
  }, [value, min, max]);
  return (
    <input
      {...rest}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const n = typedNumber(e.target.value, min, max);
        if (n !== null && n !== value) onValue(n);
      }}
      onBlur={(e) => {
        const n = settledNumber(text, value, min, max);
        setText(String(n));
        if (n !== value) onValue(n);
        onBlur?.(e);
      }}
    />
  );
}
