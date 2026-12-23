import { MapPin, Clock, Footprints, Sparkles, BookOpen, ArrowDownUp } from 'lucide-react';
import type { ExperienceStop, StopKind } from '../types';
import { STOP_KINDS } from '../constants';
import { buildReservationLinks } from '../lib/reservations';
import { walkingDirectionsUrl } from '../lib/itinerary';
import { DeleteIcon, ExternalLinkIcon, ImageIcon, ReportContentButton, ShuffleIcon, SparklesIcon, RetryIcon, openCreditsSheet } from '../ui-kit';

interface Props {
  stop: ExperienceStop;
  index: number;
  city?: string;
  whenISO?: string;
  startTime?: string;
  party?: number;
  /** The stop before this one: the walk line opens walking directions from it. */
  prevName?: string;
  highlighted?: boolean;
  dimmed?: boolean;
  /** Repaint this card after a failed image. */
  onRetryImage?: () => void;
  /** Paint this card's picture on request (only the first stop is painted automatically). */
  onShowImage?: () => void;
  /** Take this stop out of the evening (no AI; the later stops move up). Left out when it can't be removed now. */
  onRemove?: () => void;
  /** Trade places with the next stop (free, offline); `nextName` names it for the button's label. */
  onSwapNext?: () => void;
  nextName?: string;
  /** Ask Eve for a different place of the same kind for this stop only. */
  onReplace?: () => void;
}

const RESERVABLE_KINDS: StopKind[] = ['dinner', 'dessert', 'drink', 'live_music'];

// Per-kind food / scene photograph used as a soft warm placeholder while
// Eve's AI image renders. The placeholder is hidden the moment the AI image
// is delivered (we toggle it via React state, not just z-stacking) so a
// stock photo can never appear over a real generation.
const KIND_PLACEHOLDERS: Record<StopKind, string> = {
  dinner: 'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?w=720&q=70&auto=format&fit=crop',
  dessert: 'https://images.unsplash.com/photo-1551024601-bec78aea704b?w=720&q=70&auto=format&fit=crop',
  drink: 'https://images.unsplash.com/photo-1551751299-1b51cab2694c?w=720&q=70&auto=format&fit=crop',
  walk: 'https://images.unsplash.com/photo-1545486332-9e0999c535b2?w=720&q=70&auto=format&fit=crop',
  live_music: 'https://images.unsplash.com/photo-1507676184212-d03ab07a01bf?w=720&q=70&auto=format&fit=crop',
  view: 'https://images.unsplash.com/photo-1502786129293-79981df4e689?w=720&q=70&auto=format&fit=crop',
  activity: 'https://images.unsplash.com/photo-1521587760476-6c12a4b040da?w=720&q=70&auto=format&fit=crop',
};

const KIND_GRADIENTS: Record<StopKind, { from: string; via: string; to: string }> = {
  dinner: { from: 'from-amber-500/30', via: 'via-rose-500/25', to: 'to-orange-700/35' },
  dessert: { from: 'from-pink-400/30', via: 'via-rose-300/25', to: 'to-amber-300/30' },
  drink: { from: 'from-purple-500/30', via: 'via-pink-500/20', to: 'to-amber-500/25' },
  walk: { from: 'from-indigo-500/25', via: 'via-purple-500/25', to: 'to-amber-300/20' },
  live_music: { from: 'from-fuchsia-500/30', via: 'via-purple-600/25', to: 'to-rose-500/30' },
  view: { from: 'from-blue-500/25', via: 'via-purple-500/25', to: 'to-amber-400/25' },
  activity: { from: 'from-emerald-500/25', via: 'via-teal-500/25', to: 'to-amber-400/25' },
};

export function StopCard({ stop, index, city, whenISO, startTime, party, prevName, highlighted, dimmed, onRetryImage, onShowImage, onRemove, onSwapNext, nextName, onReplace }: Props) {
  const kindMeta = STOP_KINDS.find((k) => k.kind === stop.kind);
  const grad = KIND_GRADIENTS[stop.kind] || KIND_GRADIENTS.dinner;
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${stop.name} ${city || ''}`.trim())}`;
  const hasError = stop.status === 'error';
  const showSkeleton = !stop.imageData && stop.status === 'generating';
  // Not painted yet (waiting for a tap on "Show picture").
  const awaitingTap = !stop.imageData && stop.status === 'pending' && !!onShowImage;
  const outOfSparks = hasError && stop.errorCode === 'insufficient_credits';

  const isReservable = RESERVABLE_KINDS.includes(stop.kind);
  const allReservationLinks = isReservable
    ? buildReservationLinks({
        restaurantName: stop.name,
        city: city || '',
        party,
        whenISO,
        startTime,
      })
    : [];

  // All three booking searches, always: they are plain search links, so there is nothing to check first (the
  // per-stop /api/reservations/check call only ever answered "all three" and cost a request per stop).
  const reservationLinks = allReservationLinks;
  const showReservations = isReservable && reservationLinks.length > 0;

  return (
    <article
      // Landscape phones (short screens) and TVs: the picture sits beside the text, so a card's name and time are in view
      // with it (a full-width 16:10 picture alone was taller than the screen).
      className={`relative rounded-3xl overflow-hidden border bg-white/[0.04] backdrop-blur animate-fade-in-up [@media(max-height:500px)]:grid [@media(max-height:500px)]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] in-[.mg-tv]:grid in-[.mg-tv]:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] shadow-[0_8px_40px_rgba(26,13,46,0.5)] transition-all duration-500 ${
        highlighted
          ? 'border-eve-gold/80 ring-2 ring-eve-gold/45 scale-[1.02] shadow-[0_0_60px_rgba(245,216,150,0.35)]'
          : dimmed
            ? 'border-white/8 opacity-50 scale-[0.98]'
            : 'border-white/12'
      }`}
      style={{ animationDelay: `${index * 120}ms` }}
    >
      <div className="aspect-[16/10] [@media(max-height:500px)]:aspect-auto [@media(max-height:500px)]:min-h-56 in-[.mg-tv]:aspect-auto in-[.mg-tv]:min-h-56 relative overflow-hidden bg-eve-ink">
        {/* Per-kind food / scene photograph — visible only until the AI image
            arrives. Hidden via stop.imageData check below so it can never
            mislead the viewer about what Eve actually produced. */}
        {!stop.imageData && !hasError && (
          <>
            <img
              src={KIND_PLACEHOLDERS[stop.kind] || KIND_PLACEHOLDERS.dinner}
              alt=""
              aria-hidden="true"
              width={720}
              height={450}
              className="absolute inset-0 w-full h-full object-cover"
              loading="lazy"
              decoding="async"
            />
            <div className={`absolute inset-0 bg-gradient-to-br ${grad.from} ${grad.via} ${grad.to} ${showSkeleton ? 'opacity-90 animate-pulse mix-blend-overlay' : 'opacity-40 mix-blend-overlay'}`} />
            {awaitingTap && (
              <div className="absolute inset-0 bg-eve-ink/60 flex items-center justify-center">
                <button
                  onClick={onShowImage}
                  className="inline-flex items-center gap-2 min-h-11 px-5 rounded-full bg-eve-ink/85 hover:bg-eve-ink border border-eve-gold/55 text-eve-gold text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-eve-gold transition-colors"
                >
                  <ImageIcon size={16} />
                  Show picture
                </button>
              </div>
            )}
          </>
        )}

        {/* Graceful error state — never expose raw error JSON */}
        {hasError && !stop.imageData && (
          <div className="absolute inset-0 bg-gradient-to-br from-eve-plum/55 via-eve-ink/70 to-eve-plum/55 flex flex-col items-center justify-center gap-2 px-6 text-center backdrop-blur-sm">
            {outOfSparks ? (
              <>
                <span className="font-serif italic text-eve-rose/95 text-base leading-snug">
                  "I'll paint this one when you have Sparks."
                </span>
                <button
                  onClick={() => openCreditsSheet('insufficient')}
                  className="mt-1 inline-flex items-center gap-1.5 min-h-11 px-4 rounded-full bg-eve-ink/70 hover:bg-eve-ink/90 border border-eve-gold/40 text-eve-gold text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-eve-gold"
                >
                  <SparklesIcon size={14} />
                  Get Sparks to see pictures
                </button>
              </>
            ) : stop.errorCode === 'image_limit' ? (
              <>
                <span className="font-serif italic text-eve-rose/95 text-base leading-snug">
                  "I've painted all I can for this hour."
                </span>
                <span className="text-xs text-eve-cream/80 italic font-serif">
                  The plan is all here. Try repainting a little later.
                </span>
              </>
            ) : stop.errorCode === 'ai_busy' || stop.errorCode === 'network' || stop.errorCode === 'timeout' ? (
              <>
                <span className="font-serif italic text-eve-rose/95 text-base leading-snug">
                  {stop.errorCode === 'ai_busy' ? '"Lots of people are asking me right now."' : '"I couldn\u2019t reach my studio."'}
                </span>
                <span className="text-xs text-eve-cream/80 italic font-serif">
                  {stop.errorCode === 'ai_busy' ? 'The plan is all here. Tap Repaint in a few seconds.' : 'Check your connection, then tap Repaint.'}
                </span>
              </>
            ) : (
              <>
                <span className="font-serif italic text-eve-rose/95 text-base leading-snug">
                  "The light wouldn't quite catch this one."
                </span>
                <span className="text-xs text-eve-cream/80 italic font-serif">
                  Picture it warmer than that.
                </span>
              </>
            )}
            {onRetryImage && !outOfSparks && (
              <button
                onClick={onRetryImage}
                className="mt-1 inline-flex items-center gap-1.5 min-h-11 px-4 rounded-full bg-eve-ink/70 hover:bg-eve-ink/90 border border-eve-gold/40 text-eve-gold text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-eve-gold"
              >
                <RetryIcon size={12} />
                Repaint
              </button>
            )}
          </div>
        )}

        {/* Real image fades in on top of the placeholder. Three layers of
            defense against pale edges from the AI generator:
              1. scale-110 over-zoom crops thin borders on all four sides
              2. top + bottom plum vignette
              3. left + right plum vignette (this is the side bleed killer) */}
        {stop.imageData && (
          <>
            <img
              src={`data:${stop.imageMime || 'image/png'};base64,${stop.imageData}`}
              alt={stop.name}
              width={512}
              height={512}
              decoding="async"
              className="absolute inset-0 w-full h-full object-cover scale-110 animate-fade-in"
            />
            <div className="absolute inset-0 pointer-events-none bg-gradient-to-t from-eve-ink/55 via-transparent to-eve-ink/15" />
            <div className="absolute inset-0 pointer-events-none bg-gradient-to-r from-eve-ink/40 via-transparent to-eve-ink/40" />
          </>
        )}

        {/* Top labels */}
        <div className="absolute top-3 left-3 right-12 flex flex-wrap items-center gap-2 z-10">
          <span className="px-2.5 py-1 rounded-full bg-eve-ink/85 backdrop-blur text-xs font-bold tracking-wide text-eve-gold border border-eve-gold/40">
            Stop {index + 1}
          </span>
          {kindMeta && (
            <span className="px-2.5 py-1 rounded-full bg-eve-ink/75 backdrop-blur text-xs font-semibold tracking-wide text-eve-cream/95">
              {kindMeta.label}
            </span>
          )}
          {stop.isEveOriginal && (
            <span className="px-2.5 py-1 rounded-full bg-eve-rose/25 border border-eve-rose/55 backdrop-blur text-xs font-bold tracking-wide text-eve-rose inline-flex items-center gap-1">
              <Sparkles size={12} />
              Eve Original
            </span>
          )}
        </div>
        {/* Report this stop (AI venue text + AI painting). */}
        <div className="absolute top-2.5 right-2.5 z-10 rounded-full bg-eve-ink/75 backdrop-blur">
          <ReportContentButton
            app="eve"
            kind="stop"
            label={`Report stop ${index + 1}`}
            content={() =>
              `Stop ${index + 1}: ${stop.name} (${stop.kind}, ${stop.approxArrival})${stop.isEveOriginal ? ' [Eve Original: special published by a restaurant]' : ''}\n${stop.oneLineVibe}\n${stop.whyThisFits}${
                stop.signatureItem ? `\nOrder or try: ${stop.signatureItem}` : ''
              }${stop.imageData ? `\nImage: AI-painted scene of ${stop.name}` : ''}`
            }
            contentKey={`${stop.name}|${stop.oneLineVibe}|${stop.imageData ? stop.imageData.length : 0}`}
          />
        </div>
        <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-eve-ink/85 backdrop-blur text-xs font-semibold tracking-wide text-eve-cream/95 inline-flex items-center gap-1 z-10">
          <Clock size={11} />
          {stop.approxArrival}
        </div>
      </div>

      <div className="p-5">
        <h3 className="font-serif text-2xl md:text-[28px] leading-tight text-eve-cream">
          {stop.name}
        </h3>
        <p className="mt-2 text-[0.9375rem] text-eve-cream/85 italic font-serif leading-snug">
          {stop.oneLineVibe}
        </p>
        <p className="mt-3 text-[0.875rem] text-white/75 leading-relaxed">{stop.whyThisFits}</p>

        {stop.signatureItem && (
          <div className="mt-4 pt-4 border-t border-white/15">
            <p className="text-xs tracking-wide italic font-serif text-eve-gold/90 mb-1">
              Order or try
            </p>
            <p className="text-[0.875rem] text-eve-cream font-medium">{stop.signatureItem}</p>
          </div>
        )}

        <div className="mt-4 flex items-center justify-between gap-3 text-xs text-white/65">
          {/* Each fact stays whole ("~60 min here"); on a narrow phone they stack instead of breaking mid-phrase. */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
            {stop.walkMinutesFromPrev > 0 &&
              (prevName ? (
                // The walk opens walking directions from the stop before (no AI, just a Maps link).
                <a
                  href={walkingDirectionsUrl(stop.name, city, prevName)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${stop.walkMinutesFromPrev} min walk from ${prevName}: walking directions (opens Maps)`}
                  title={`Walking directions from ${prevName}`}
                  className="hit-44 relative inline-flex items-center gap-1 whitespace-nowrap underline decoration-dotted decoration-eve-gold/40 underline-offset-4 hover:text-eve-cream transition-colors"
                >
                  <Footprints size={11} aria-hidden="true" />
                  {stop.walkMinutesFromPrev} min walk
                </a>
              ) : (
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <Footprints size={11} />
                  {stop.walkMinutesFromPrev} min walk
                </span>
              ))}
            {stop.durationMinutes > 0 && (
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <MapPin size={11} />~{stop.durationMinutes} min here
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onReplace && (
              <button
                type="button"
                onClick={onReplace}
                aria-label={`Another place instead of ${stop.name}`}
                title="Another place like this"
                className="hit-44 relative inline-flex items-center justify-center w-7 h-7 rounded-full border border-white/15 hover:border-eve-gold/50 text-eve-cream/60 hover:text-eve-gold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-eve-gold"
              >
                <ShuffleIcon size={12} />
              </button>
            )}
            {onSwapNext && (
              <button
                type="button"
                onClick={onSwapNext}
                data-swap-next=""
                aria-label={`Go to ${nextName || 'the next stop'} before ${stop.name}`}
                title={nextName ? `Swap with ${nextName}` : 'Swap with the next stop'}
                className="hit-44 relative inline-flex items-center justify-center w-7 h-7 rounded-full border border-white/15 hover:border-eve-gold/50 text-eve-cream/60 hover:text-eve-gold transition-colors outline-none focus-visible:ring-2 focus-visible:ring-eve-gold"
              >
                <ArrowDownUp size={12} aria-hidden="true" />
              </button>
            )}
            {onRemove && (
              <button
                type="button"
                onClick={onRemove}
                aria-label={`Remove ${stop.name} from the evening`}
                title="Remove this stop"
                className="hit-44 relative inline-flex items-center justify-center w-7 h-7 rounded-full border border-white/15 hover:border-eve-rose/50 text-eve-cream/60 hover:text-eve-rose transition-colors outline-none focus-visible:ring-2 focus-visible:ring-eve-gold"
              >
                <DeleteIcon size={12} />
              </button>
            )}
            <a
              href={mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hit-44 relative inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-eve-gold/15 hover:bg-eve-gold/25 border border-eve-gold/40 text-eve-gold text-xs font-semibold tracking-wide transition-colors"
            >
              <MapPin size={12} />
              Maps
              <ExternalLinkIcon size={12} />
            </a>
          </div>
        </div>

        {/* Reservation deep links — only show platforms that actually list
            the venue. Hides the whole section if none do. */}
        {showReservations && (
          <div className="mt-3 pt-3 border-t border-white/10">
            <div className="flex items-center gap-1.5 mb-1.5">
              <BookOpen size={11} className="text-eve-gold/80" />
              <span className="text-xs tracking-wide uppercase text-eve-cream/55 font-semibold">
                Book a table
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {reservationLinks.map((link) => (
                <a
                  key={link.platform}
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hit-44 relative inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-eve-ink-soft hover:bg-mg-surface-2 border border-eve-gold/25 hover:border-eve-gold/45 text-eve-gold text-xs font-semibold tracking-wide transition-colors"
                >
                  {link.label}
                  <ExternalLinkIcon size={12} />
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
