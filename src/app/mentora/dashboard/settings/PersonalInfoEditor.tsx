'use client';

import { useState, useTransition, type FormEvent } from 'react';
import { Check, Save } from 'lucide-react';
import { updateMentoraPersonalInfo } from '@/lib/actions/mentora/profile';
import styles from './settings.module.css';

type Props = {
  firstName: string;
  lastName: string;
  email: string;
  location: string;
  timezone: string;
};

export default function PersonalInfoEditor({ firstName, lastName, email, location, timezone }: Props) {
  const [values, setValues] = useState({ firstName, lastName, location, timezone });
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const update = (key: keyof typeof values, value: string) => setValues((current) => ({ ...current, [key]: value }));
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage('');
    setError('');
    startTransition(async () => {
      const result = await updateMentoraPersonalInfo({
        ...values,
        location: values.location.trim() || null,
      });
      if (result.status !== 'success') {
        setError('Impossible d’enregistrer ces informations. Vérifiez le fuseau horaire et réessayez.');
        return;
      }
      setMessage('Vos informations personnelles sont enregistrées.');
    });
  };

  return <form className={styles.personalForm} onSubmit={submit}>
    <p className={styles.skillEditorHint}>Ces informations apparaissent sur votre compte Mentora et aident à personnaliser votre expérience.</p>
    <div className={styles.personalFields}>
      <label>Prénom<input required maxLength={100} autoComplete="given-name" value={values.firstName} onChange={(event) => update('firstName', event.target.value)} /></label>
      <label>Nom<input required maxLength={100} autoComplete="family-name" value={values.lastName} onChange={(event) => update('lastName', event.target.value)} /></label>
      <label className={styles.personalWide}>Adresse e-mail<input value={email} readOnly aria-describedby="email-help" /><small id="email-help">Pour modifier votre adresse, passez par Sécurité et compte afin de la vérifier.</small></label>
      <label>Ville<input maxLength={200} autoComplete="address-level2" value={values.location} onChange={(event) => update('location', event.target.value)} placeholder="Votre ville" /></label>
      <label>Fuseau horaire<input required maxLength={100} value={values.timezone} onChange={(event) => update('timezone', event.target.value)} placeholder="Europe/Paris" /></label>
    </div>
    {error && <p className={styles.skillEditorError} role="alert">{error}</p>}
    {message && <p className={styles.personalSuccess} role="status"><Check size={14} />{message}</p>}
    <button className={styles.personalSave} type="submit" disabled={pending}><Save size={14} />{pending ? 'Enregistrement…' : 'Enregistrer les modifications'}</button>
  </form>;
}
