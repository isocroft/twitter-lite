import './character-counter.css';

const RADIUS = 10;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const WARNING_ZONE = 20;

/* @INFO: >= 3:1 against white (WCAG non-text contrast) */
const COLORS = {
  normal: '#1d9bf0',
  warning: '#d97706', /* amber */
  over: '#dc2626', /* red */
};

/**
 * @INFO: Circular character counter:
 * 
 * - both circles share the same centre (15,15) and the progress ring rotates around it,
 * - the existing circle is updated (no innerHTML rebuild), so the CSS transition animates,
 * - the remaining count is shown in the last 20 characters (colour is never the only signal),
 * - screen readers get a polite live text instead of the graphic.
 */
export function CharacterCounter({ count, max }: { count: number; max: number }) {
  const percentage = Math.min(count / max, 1);
  const remaining = max - count;
  const tone = count > max ? 'over' : remaining <= WARNING_ZONE ? 'warning' : 'normal';
  const showNumber = remaining <= WARNING_ZONE;

  return (
    <span className="character-counter" data-tone={tone}>
      <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true" focusable="false">
        {/* Background Circle */}
        <circle cx="15" cy="15" r={RADIUS} fill="none" stroke="#cfd9de" strokeWidth="3" />
        {/* Progress Circle (starts from the top) */}
        <circle
          className="character-counter-progress"
          cx="15"
          cy="15"
          r={RADIUS}
          fill="none"
          stroke={COLORS[tone]}
          strokeWidth={tone === 'over' ? 4 : 3}
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE - percentage * CIRCUMFERENCE}
          strokeLinecap="round"
          transform="rotate(-90 15 15)"
        />
      </svg>
      {showNumber ? (
        <span className="character-counter-number" aria-hidden="true">{remaining}</span>
      ) : null}
      <span className="sr-only" aria-live="polite">
        {showNumber ? (remaining >= 0 ? `${remaining} characters left` : `${-remaining} characters over the limit`) : ''}
      </span>
    </span>
  );
}
