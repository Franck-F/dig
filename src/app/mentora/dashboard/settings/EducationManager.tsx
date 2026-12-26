'use client';

import { useState, useTransition } from 'react';
import { Plus, Trash2 } from '@/components/icons';
import { addMentorEducation, deleteMentorEducation } from './actions';
import styles from './settings.module.css';

export type EducationEntry = { id: string; institution: string; degree: string; fieldOfStudy: string; startYear: number; endYear: number | null; isCurrent: boolean };

export default function EducationManager({ entries }: { entries: EducationEntry[] }) {
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();
  function submit(formData: FormData) {
    setError('');
    startTransition(async () => {
      const result = await addMentorEducation(formData);
      if (!result.ok) setError(result.error || 'Impossible d’enregistrer cette formation.');
      else setAdding(false);
    });
  }
  function remove(id: string) {
    startTransition(async () => { await deleteMentorEducation(id); });
  }
  return <div className={styles.educationManager}>
    {entries.map((entry) => <article className={styles.educationEntry} key={entry.id}><span className={styles.educationIcon}><GraduationCapIcon /></span><div><strong>{entry.degree} · {entry.fieldOfStudy}</strong><p>{entry.institution}</p><small>{entry.startYear} – {entry.isCurrent ? 'En cours' : entry.endYear}</small></div><button type="button" aria-label={`Supprimer ${entry.degree}`} disabled={pending} onClick={() => remove(entry.id)}><Trash2 size={15} /></button></article>)}
    {adding ? <form action={submit} className={styles.educationForm}>
      <label>Établissement<input name="institution" required maxLength={120} placeholder="Université, école…" /></label>
      <label>Diplôme<input name="degree" required maxLength={120} placeholder="Licence, Master…" /></label>
      <label>Domaine d’études<input name="fieldOfStudy" required maxLength={120} placeholder="Informatique, design…" /></label>
      <label>Année de début<input name="startYear" type="number" required min={1950} max={new Date().getFullYear()} /></label>
      <label>Année de fin<input name="endYear" type="number" min={1950} max={new Date().getFullYear()} /></label>
      <label className={styles.currentCheck}><input name="isCurrent" type="checkbox" /> Formation en cours</label>
      {error && <p className={styles.formError} role="alert">{error}</p>}
      <div className={styles.formActions}><button type="button" onClick={() => { setAdding(false); setError(''); }}>Annuler</button><button type="submit" disabled={pending}>{pending ? 'Enregistrement…' : 'Enregistrer la formation'}</button></div>
    </form> : <button type="button" className={styles.addEducation} onClick={() => setAdding(true)}><Plus size={14} /> Ajouter une formation</button>}
  </div>;
}

function GraduationCapIcon() {
  return <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m22 10-10-5-10 5 10 5 10-5Z"/><path d="M6 12v5c3.5 3 8.5 3 12 0v-5M22 10v6"/></svg>;
}
