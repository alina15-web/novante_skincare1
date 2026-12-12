import React from 'react';
import { useStore } from '../context/StoreContext';
import { announcementOf } from '../utils/announcement';

/** Seconds for one pass of the whole list across the screen (calm, readable pace). */
const SECONDS_PER_LIST = 32;
/** Copies of the list in each half of the track, so one half is wider than any screen. */
const COPIES = 3;

function Group({ items }: { items: string[] }) {
  return (
    <div className="flex shrink-0 items-center" aria-hidden="true">
      {Array.from({ length: COPIES }).flatMap((_, copy) =>
        items.map((text, i) => (
          <span key={`${copy}-${i}`} className="flex items-center whitespace-nowrap">
            <span className="mr-2 text-[#D9C7A0]">✦</span>
            <span>{text}</span>
            <span className="mx-5 text-[#D9C7A0]/70">•</span>
          </span>
        ))
      )}
    </div>
  );
}

/** Running line above the header; texts come from the site settings (/admin). */
export function AnnouncementBar() {
  const { settings, loading } = useStore();
  const { enabled, items } = announcementOf(settings);
  // Wait for the saved settings, so the default texts never flash before the store's own.
  if (loading || !enabled) return null;

  return (
    <div
      className="ticker relative h-[34px] overflow-hidden bg-[#0E2B26] text-[12.5px] font-medium tracking-[0.04em] text-[#F3F6F4]"
      role="region"
      aria-label="Объявления магазина"
    >
      {/* Screen readers get the list once, without the moving copies. */}
      <ul className="sr-only">
        {items.map((text) => (
          <li key={text}>{text}</li>
        ))}
      </ul>
      <div
        className="ticker-track flex h-full w-max items-center"
        style={{ '--ticker-duration': `${SECONDS_PER_LIST * COPIES}s` } as React.CSSProperties}
      >
        <Group items={items} />
        <Group items={items} />
      </div>
      {/* Soft fade at the edges */}
      <div className="pointer-events-none absolute inset-y-0 left-0 w-10 bg-gradient-to-r from-[#0E2B26] to-transparent" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-[#0E2B26] to-transparent" />
    </div>
  );
}
