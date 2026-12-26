'use client';

import { useRef, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from '@/components/icons';
import styles from './LandingCarousel.module.css';

export default function LandingCarousel({ children, className, label }: { children: ReactNode; className: string; label: string }) {
  const rail = useRef<HTMLDivElement>(null);
  const scroll = (direction: -1 | 1) => rail.current?.scrollBy({ left: direction * Math.max(280, rail.current.clientWidth * 0.8), behavior: 'smooth' });
  return <>
    <div ref={rail} className={className} role="region" aria-label={label}>{children}</div>
    <div className={styles.controls}>
      <button type="button" aria-label={`${label} — précédent`} onClick={() => scroll(-1)}><ChevronLeft size={16} /></button>
      <button type="button" aria-label={`${label} — suivant`} onClick={() => scroll(1)}><ChevronRight size={16} /></button>
    </div>
  </>;
}
