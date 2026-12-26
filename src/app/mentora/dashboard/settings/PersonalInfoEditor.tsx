'use client';

import { useRef, useState, useTransition, type ChangeEvent, type FormEvent } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Camera, Check, Save, Trash2 } from '@/components/icons';
import { updateMentoraPersonalInfo } from '@/lib/actions/mentora/profile';
import { resizeImageToDataUrl } from '@/lib/images/resize';
import styles from './settings.module.css';

type Props = {
  firstName: string;
  lastName: string;
  email: string;
  location: string;
  timezone: string;
  photoUrl: string | null;
  fallbackPhotoUrl: string | null;
};

export default function PersonalInfoEditor({ firstName, lastName, email, location, timezone, photoUrl: initialPhotoUrl, fallbackPhotoUrl }: Props) {
  const [values, setValues] = useState({ firstName, lastName, location, timezone });
  const [photoUrl, setPhotoUrl] = useState(initialPhotoUrl ?? '');
  const [photoChanged, setPhotoChanged] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const photoInput = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const update = (key: keyof typeof values, value: string) => setValues((current) => ({ ...current, [key]: value }));
  const choosePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setPhotoError('');
    if (!file.type.startsWith('image/')) {
      setPhotoError('Choisissez un fichier image (PNG, JPG, WebP ou GIF).');
      return;
    }
    setPhotoBusy(true);
    try {
      const resized = await resizeImageToDataUrl(file, 320);
      if (Math.floor(resized.length * 0.75) > 250 * 1024) {
        setPhotoError('Cette image reste trop volumineuse après compression. Essayez une image plus légère.');
        return;
      }
      setPhotoUrl(resized);
      setPhotoChanged(true);
    } catch {
      setPhotoError('Impossible de lire cette image. Essayez un autre fichier.');
    } finally {
      setPhotoBusy(false);
    }
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setMessage('');
    setError('');
    startTransition(async () => {
      const result = await updateMentoraPersonalInfo({
        ...values,
        location: values.location.trim() || null,
        ...(photoChanged ? { photoUrl: photoUrl || null } : {}),
      });
      if (result.status !== 'success') {
        setError('Impossible d’enregistrer ces informations. Vérifiez le fuseau horaire et réessayez.');
        return;
      }
      setMessage('Vos informations personnelles sont enregistrées.');
      setPhotoChanged(false);
      router.refresh();
    });
  };

  return <form className={styles.personalForm} onSubmit={submit}>
    <p className={styles.skillEditorHint}>Ces informations apparaissent sur votre compte Mentora et aident à personnaliser votre expérience.</p>
    <div className={styles.personalPhoto}>
      <div className={styles.personalPhotoPreview}>
        {photoUrl || fallbackPhotoUrl ? <Image src={photoUrl || fallbackPhotoUrl!} alt={`Photo de profil de ${values.firstName}`} width={72} height={72} unoptimized /> : <span aria-hidden="true">{values.firstName.trim().slice(0, 1).toUpperCase() || '?'}</span>}
      </div>
      <div className={styles.personalPhotoInfo}>
        <strong>Photo de profil</strong>
        <p>Choisissez une image carrée. Elle sera recadrée et optimisée automatiquement.</p>
        <div className={styles.personalPhotoActions}>
          <input ref={photoInput} className={styles.visuallyHidden} type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={choosePhoto} aria-label="Choisir une photo de profil" />
          <button type="button" onClick={() => photoInput.current?.click()} disabled={photoBusy || pending}><Camera size={14} />{photoBusy ? 'Préparation…' : photoUrl ? 'Changer la photo' : 'Ajouter une photo'}</button>
          {photoUrl && <button type="button" onClick={() => { setPhotoUrl(''); setPhotoChanged(true); setPhotoError(''); }} disabled={photoBusy || pending}><Trash2 size={14} />Retirer</button>}
        </div>
        {photoError && <p className={styles.personalPhotoError} role="alert">{photoError}</p>}
      </div>
    </div>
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
