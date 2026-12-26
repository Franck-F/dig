'use client';

import { useState } from 'react';
import { Plus } from '@/components/icons';
import styles from './LandingFaq.module.css';

type FaqTab = { id: string; label: string; items: Array<{ q: string; a: string }> };

export default function LandingFaq({ tabs }: { tabs: FaqTab[] }) {
  const [active, setActive] = useState(tabs[0]?.id ?? 'general');
  const [open, setOpen] = useState(0);
  const selected = tabs.find((tab) => tab.id === active) ?? tabs[0];
  return <div className={styles.faq}>
    <div className={styles.tabs} role="tablist" aria-label="FAQ">
      {tabs.map((tab) => <button key={tab.id} type="button" role="tab" aria-selected={active === tab.id} onClick={() => { setActive(tab.id); setOpen(0); }}>{tab.label}</button>)}
    </div>
    <div className={styles.questions} role="tabpanel">
      {selected?.items.map((item, index) => <article className={styles.item} key={`${selected.id}-${index}`}>
        <button type="button" aria-expanded={open === index} onClick={() => setOpen(open === index ? -1 : index)}><span>{item.q}</span><Plus size={16} /></button>
        {open === index && <p>{item.a}</p>}
      </article>)}
    </div>
  </div>;
}
