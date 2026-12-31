import type { Availability } from '../booking/types';
import { StatusSwatch, STATUS_LABEL } from './ui';

const ORDER: Availability[] = ['available', 'partial', 'booked', 'mine', 'closed', 'unknown'];

interface Props {
  counts: Record<Availability, number>;
  hidden: Availability[];
  onToggle: (s: Availability) => void;
}

/**
 * What the colours mean, always in view. Each one is also a filter: press it to
 * take those spaces off the plan. Only what's on the plan right now is listed.
 */
export function Legend({ counts, hidden, onToggle }: Props) {
  return (
    <div className="fp-legend" role="group" aria-label="What the colours mean">
      {ORDER.filter((s) => counts[s] > 0 || hidden.includes(s)).map((s) => (
        <button key={s} type="button" aria-pressed={!hidden.includes(s)} onClick={() => onToggle(s)} title={`${hidden.includes(s) ? 'Show' : 'Hide'} these on the plan`}>
          <StatusSwatch status={s} />{STATUS_LABEL[s]} <b>{counts[s]}</b>
        </button>
      ))}
    </div>
  );
}
