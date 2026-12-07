/* generated from app-platform/ui-kit — edit there and re-sync. */
// "Share result" in one tap (utils/resultShare.ts): the results card picture where the phone can share files, else
// the result as text with the link. Opt-in for any game's results screen (host or phone); the bigger ShareSheet
// (post / story / video) stays where a game has it.
import { useRef, useState } from 'react';
import type { ScoreCardData } from '../utils/scoreCard';
import { shareResultCard } from '../utils/resultShare';
import { Button } from './Button';
import type { ButtonSize, ButtonVariant } from './Button';
import { ShareIcon } from './icons';

export interface ShareResultButtonProps {
  /** The same data as the results card. */
  data: ScoreCardData;
  /** Default "Share result". */
  label?: string;
  /** Default 'outline' (gold outline, like the games' other secondary buttons). */
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
}

export function ShareResultButton({ data, label = 'Share result', variant = 'outline', size = 'md', className }: ShareResultButtonProps) {
  const [busy, setBusy] = useState(false);
  const running = useRef(false); // a double tap opens one share sheet, not two
  return (
    <Button
      variant={variant}
      size={size}
      loading={busy}
      {...(className ? { className } : {})}
      onClick={async () => {
        if (running.current) return;
        running.current = true;
        setBusy(true);
        try {
          await shareResultCard(data);
        } finally {
          running.current = false;
          setBusy(false);
        }
      }}
    >
      <ShareIcon size={16} />
      {label}
    </Button>
  );
}

export default ShareResultButton;
