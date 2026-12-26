'use client';

import { useState, useTransition } from 'react';
import { Heart } from '@/components/icons';
import { toggleSavedMentor } from '@/lib/actions/mentora/saved-mentors';
import styles from './MentorDirectoryCard.module.css';

export default function SaveMentorButton({ mentorProfileId, initialSaved, labels, variant = 'icon' }: { mentorProfileId: string; initialSaved: boolean; labels: { save: string; remove: string }; variant?: 'icon' | 'profile' }) {
  const [saved, setSaved] = useState(initialSaved);
  const [pending, startTransition] = useTransition();
  const label = saved ? labels.remove : labels.save;
  return <button className={`${styles.save} ${variant === 'profile' ? styles.saveProfile : ''} ${saved ? styles.isSaved : ''}`} type="button" aria-label={label} aria-pressed={saved} title={label} disabled={pending} onClick={() => {
    const before = saved;
    setSaved(!before);
    startTransition(async () => {
      try {
        const result = await toggleSavedMentor({ mentorProfileId });
        if (result.status === 'success') setSaved(result.data?.saved ?? !before);
        else setSaved(before);
      } catch { setSaved(before); }
    });
  }}><Heart size={16} fill={saved ? 'currentColor' : 'none'} />{variant === 'profile' && label}</button>;
}
