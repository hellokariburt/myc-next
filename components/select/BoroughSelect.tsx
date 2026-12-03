'use client';

import { useState, useRef, useEffect } from 'react';
import { IconMapPin } from '@tabler/icons-react';

import { t } from '@/lib/i18n';

const boroughs = [
  { value: 'manhattan', label: 'Manhattan' },
  { value: 'brooklyn', label: 'Brooklyn' },
  { value: 'queens', label: 'Queens' },
  { value: 'bronx', label: 'Bronx' },
  { value: 'staten-island', label: 'Staten Island' },
  { value: 'jersey-city', label: 'Jersey City' },
];

const BoroughSelect = ({ value, setValue }: BoroughSelectProps) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Keyboard users previously had no way out: the panel closed only on an
  // outside mousedown. Since it is absolutely positioned over the day/time
  // selects below it, tabbing past the last checkbox landed focus on a control
  // completely hidden behind the panel.
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onFocusIn = (e: FocusEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('focusin', onFocusIn);
    };
  }, [open]);

  const toggle = (borough: string) => {
    if (value.includes(borough)) {
      setValue(value.filter((v) => v !== borough));
    } else {
      setValue([...value, borough]);
    }
  };

  const display =
    value.length > 0
      ? value.map((v) => boroughs.find((b) => b.value === v)?.label).join(', ')
      : t('mics.selects.allBoroughs');

  return (
    <div className="relative flex-1 min-w-0" ref={ref}>
      {/* aria-haspopup is "true", not "listbox": this opens a group of
          checkboxes, not option rows. Claiming listbox tells a screen reader to
          expect arrow-key navigation that does not exist here. */}
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-haspopup="true"
        className="flex items-center gap-2 w-full pl-3 pr-8 py-2.5 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-left hover:border-slate-400 transition-colors"
      >
        <IconMapPin size={16} className="text-slate-400 shrink-0" />
        <span className={value.length > 0 ? 'text-slate-800 truncate' : 'text-slate-600 truncate'}>
          {display}
        </span>
      </button>
      <svg
        className="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
      >
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
      </svg>
      {open && (
        <div
          className="absolute mt-1 w-full bg-white border border-slate-200 rounded-lg shadow-lg z-50 py-1"
          role="group"
          aria-label="Borough options"
        >
          {boroughs.map((b) => (
            <label
              key={b.value}
              className="flex items-center gap-2 px-3 py-2 hover:bg-slate-50 cursor-pointer text-sm"
            >
              <input
                type="checkbox"
                checked={value.includes(b.value)}
                onChange={() => toggle(b.value)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              {b.label}
            </label>
          ))}
        </div>
      )}
    </div>
  );
};

type BoroughSelectProps = {
  value: string[];
  setValue: (val: string[]) => void;
};

export default BoroughSelect;
