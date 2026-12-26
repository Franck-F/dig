'use client';

import { useState, useTransition } from 'react';
import { Check, Plus, Search, Wrench } from 'lucide-react';
import { addMenteeGoalSkill, removeMenteeGoalSkill } from '@/lib/actions/mentora/mentee-profile';
import styles from './settings.module.css';

type SkillOption = { id: string; slug: string; name: string };
type Props = {
  skills: SkillOption[];
  selected: { skillId: string; slug: string; name: string }[];
};

export default function MenteeSkillsEditor({ skills, selected }: Props) {
  const [chosen, setChosen] = useState(() => new Map(selected.map((item) => [item.slug, item])));
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const visibleSkills = skills.filter((skill) => skill.name.toLocaleLowerCase('fr').includes(query.trim().toLocaleLowerCase('fr')));

  const toggle = (skill: SkillOption) => {
    if (pending) return;
    const current = chosen.get(skill.slug);
    setError('');
    startTransition(async () => {
      const result = current
        ? await removeMenteeGoalSkill({ skillId: current.skillId })
        : await addMenteeGoalSkill({ skillId: skill.id });
      if (result.status !== 'success') {
        setError('La modification n’a pas pu être enregistrée. Réessayez.');
        return;
      }
      setChosen((previous) => {
        const next = new Map(previous);
        if (current) next.delete(skill.slug);
        else next.set(skill.slug, { skillId: skill.id, slug: skill.slug, name: skill.name });
        return next;
      });
    });
  };

  return <div className={styles.goalSkillEditor}>
    <p className={styles.skillEditorHint}>Choisissez les sujets sur lesquels vous souhaitez progresser. Vos changements sont enregistrés directement.</p>
    <label className={styles.skillSearch}><Search size={15} /><span className="sr-only">Rechercher une compétence</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher une compétence" /></label>
    <div className={styles.skillChoices}>
      {visibleSkills.map((skill) => {
        const active = chosen.has(skill.slug);
        return <button key={skill.slug} type="button" aria-pressed={active} disabled={pending} onClick={() => toggle(skill)}>
          {active ? <Check size={14} /> : <Plus size={14} />}{skill.name}
        </button>;
      })}
    </div>
    {error && <p className={styles.skillEditorError} role="alert">{error}</p>}
    <p className={styles.skillEditorCount}><Wrench size={14} /> {chosen.size} compétence{chosen.size === 1 ? '' : 's'} sélectionnée{chosen.size === 1 ? '' : 's'}</p>
  </div>;
}

