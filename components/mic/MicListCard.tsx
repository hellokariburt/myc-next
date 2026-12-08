import Link from 'next/link';
import { MicListItem } from '@/lib/types/mic';
import changeTime from '@/lib/utils/changeTime';
import capitalizeDay from '@/lib/utils/capitalizeDay';
import {
  getBoroughBorderColor,
  getBoroughBadgeClasses,
  getBoroughDisplayShort,
} from '@/lib/utils/boroughColor';
import { isFreeCost } from '@/lib/utils/isFree';
import { buildMicPath } from '@/lib/utils/micUrl';
import { formatMiles } from '@/lib/utils/distance';
import ShowThumbnail from '../shows/ShowThumbnail';
import ReportButton from './ReportButton';

interface Props {
  mic: MicListItem;
  className?: string;
  hideBoroughBadge?: boolean;
  /** Hide the weekday label — redundant when the list is already filtered to one day. */
  hideDay?: boolean;
  /** Distance in miles from the visitor, when "Near me" is active; null otherwise. */
  distanceMi?: number | null;
}

// one-line badge token; prose like "but you get a free drink" moves to a caption
function costToken(cost: string | null | undefined, isFree: boolean): string {
  if (isFree) return 'Free';
  const dollars = (cost || '').match(/\$\d+(?:\.\d{2})?/);
  if (dollars) return dollars[0];
  const c = (cost || '').trim();
  return c.length <= 14 ? c : 'Paid';
}

export default function MicListCard({
  mic,
  className = '',
  hideBoroughBadge,
  hideDay,
  distanceMi,
}: Props) {
  const isFree = isFreeCost(mic.mic_cost?.cost_amount);
  const rawCost = mic.mic_cost?.cost_amount || 'Free';
  const token = costToken(rawCost, isFree);
  const costCaption = token !== rawCost && rawCost.length > token.length ? rawCost : null;

  // A handful of snapshot records have no recovered detail id (id 0); render
  // them as a non-clickable card rather than a link to /mics/0-... (a 404).
  // h-full lets the card fill its wrapper so the absolutely-pinned report flag
  // anchors to the card's real bottom edge. In a multi-column grid
  // (e.g. the homepage), grid items stretch to the tallest card in the row; without
  // h-full a short card's wrapper stretches past the card and the flag floats below it.
  const baseClass = `flex h-full bg-white border border-slate-200 border-l-[6px] ${getBoroughBorderColor(
    mic.borough || ''
  )} rounded-xl px-5 py-4 shadow-sm`;

  const body = (
    <div className="flex flex-row gap-4 lg:gap-6 min-w-0 w-full items-start">
      <div className="hidden sm:block shrink-0">
        <ShowThumbnail name={mic.mic_address?.venue || mic.name || ''} image={mic.venue_image} />
      </div>
      <div className="pr-3 lg:pr-4 pt-0.5 border-r border-slate-200 shrink-0 w-[88px] lg:w-[110px]">
        {!hideDay && (
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            {capitalizeDay(mic.day || '')}
          </p>
        )}
        <p className="text-xl lg:text-2xl font-bold text-slate-900 tabular-nums leading-tight">
          {changeTime(mic.start_time || '')}
        </p>
        {mic.mic_occurrence?.schedule && (
          <p className="text-xs text-slate-500 pt-2">{mic.mic_occurrence.schedule}</p>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-base lg:text-lg font-semibold text-slate-900 group-hover:underline decoration-slate-400 underline-offset-2 line-clamp-2 break-words">
          {mic.name}
        </p>
        <p className="text-slate-600 text-sm lg:text-base line-clamp-2 break-words">
          {mic.mic_address?.venue}
          {mic.mic_address?.neighborhood && (
            <span className="text-slate-500"> · {mic.mic_address.neighborhood}</span>
          )}
        </p>
        {costCaption && <p className="text-xs text-slate-500 pt-0.5 line-clamp-1">{costCaption}</p>}
        <div className="flex flex-wrap items-center gap-2 pt-2 pr-9">
          {typeof distanceMi === 'number' && (
            <span className="inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 ring-1 ring-blue-200">
              {formatMiles(distanceMi)}
            </span>
          )}
          {!hideBoroughBadge && mic.borough && (
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${getBoroughBadgeClasses(
                mic.borough
              )}`}
            >
              {getBoroughDisplayShort(mic.borough)}
            </span>
          )}
          <span
            className={`inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-xs font-medium ring-1 ${
              isFree
                ? 'bg-green-50 text-green-700 ring-green-200'
                : 'bg-amber-50 text-amber-700 ring-amber-200'
            }`}
          >
            {token}
          </span>
        </div>
      </div>
    </div>
  );

  // The report control is a sibling of the card, never a child of the <Link>
  // (a button nested in an anchor is invalid HTML), so it lives in a relative
  // wrapper and is pinned to the bottom-right corner.
  const reportButton = (
    <ReportButton micId={mic.id} micName={mic.name} className="absolute bottom-2 right-2" />
  );

  if (!mic.id) {
    return (
      <div className={`relative ${className}`}>
        <div className={baseClass}>{body}</div>
      </div>
    );
  }

  return (
    <div className={`relative ${className}`}>
      <Link
        href={buildMicPath(mic)}
        aria-label={`${mic.name || 'Mic'} — ${capitalizeDay(mic.day || '')} at ${changeTime(
          mic.start_time || ''
        )}, ${mic.mic_cost?.cost_amount || 'Free'}`}
        className={`${baseClass} group hover:shadow-md hover:-translate-y-0.5 transition-all focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2`}
      >
        {body}
      </Link>
      {reportButton}
    </div>
  );
}
