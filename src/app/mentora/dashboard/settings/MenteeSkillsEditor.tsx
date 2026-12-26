'use client';

import { useState, useTransition } from 'react';
import { Check, Plus, Search, Wrench } from '@/components/icons';
import { addMenteeGoalSkill, createAndAddMenteeGoalSkill, removeMenteeGoalSkill } from '@/lib/actions/mentora/mentee-profile';
import styles from './settings.module.css';

type SkillOption = { id: string; slug: string; name: string };
type SkillCategory = 'TECHNICAL' | 'SOFT' | 'CAREER' | 'BUSINESS' | 'CREATIVE';
const categoryLabels: { value: SkillCategory; label: string }[] = [
  { value: 'TECHNICAL', label: 'Technique' },
  { value: 'SOFT', label: 'Compétence humaine' },
  { value: 'CAREER', label: 'Carrière' },
  { value: 'BUSINESS', label: 'Business' },
  { value: 'CREATIVE', label: 'Création' },
];
type Props = {
  skills: SkillOption[];
  selected: { skillId: string; slug: string; name: string }[];
};

export default function MenteeSkillsEditor({ skills, selected }: Props) {
  const [chosen, setChosen] = useState(() => new Map(selected.map((item) => [item.slug, item])));
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<SkillCategory>('TECHNICAL');
  const visibleSkills = skills.filter((skill) => skill.name.toLocaleLowerCase('fr').includes(query.trim().toLocaleLowerCase('fr')));
  const normalizedQuery = query.trim().replace(/\s+/g, ' ');
  const exactMatch = skills.some((skill) => skill.name.toLocaleLowerCase('fr') === normalizedQuery.toLocaleLowerCase('fr'));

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

  const createSkill = () => {
    if (pending || normalizedQuery.length < 2 || exactMatch) return;
    setError('');
    startTransition(async () => {
      const result = await createAndAddMenteeGoalSkill({ name: normalizedQuery, category });
      if (result.status !== 'success' || !result.data) {
        setError('Cette compétence n’a pas pu être ajoutée. Vérifiez le nom puis réessayez.');
        return;
      }
      const skill = result.data;
      setChosen((previous) => new Map(previous).set(skill.slug, { skillId: skill.skillId, slug: skill.slug, name: skill.name }));
      setQuery('');
    });
  };

  return <div className={styles.goalSkillEditor}>
    <p className={styles.skillEditorHint}>Choisissez les sujets sur lesquels vous souhaitez progresser. Vos changements sont enregistrés directement.</p>
    <label className={styles.skillSearch}><Search size={15} /><span className="sr-only">Rechercher une compétence</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher une compétence" /></label>
    {normalizedQuery.length >= 2 && !exactMatch && <div className={styles.addSkillRow}>
      <span>Cette compétence n’est pas dans la liste ?</span>
      <select aria-label="Catégorie de la compétence" value={category} onChange={(event) => setCategory(event.target.value as SkillCategory)} disabled={pending}>
        {categoryLabels.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
      </select>
      <button type="button" onClick={createSkill} disabled={pending}>
        <Plus size={14} /> Ajouter « {normalizedQuery} »
      </button>
    </div>}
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

