'use client';

import { useState, useTransition } from 'react';
import { Save } from '@/components/icons';
import { addSessionNotes } from '@/lib/actions/mentora/sessions';
import styles from './live.module.css';

export default function LiveSessionNotes({ sessionId, initialNotes, isMentor, initialPrivateNotes }: { sessionId: string; initialNotes: string; isMentor: boolean; initialPrivateNotes: string }) {
  const [notes, setNotes] = useState(initialNotes);
  const [privateNotes, setPrivateNotes] = useState(initialPrivateNotes);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  function save() {
    setMessage(null);
    startTransition(async () => {
      const result = await addSessionNotes({ sessionId, sharedNotes: notes, ...(isMentor ? { mentorNotesPrivate: privateNotes } : {}) });
      setMessage(result.status === 'success' ? 'Notes enregistrées.' : 'Impossible d’enregistrer les notes. Réessayez.');
    });
  }
  return <div className={styles.notesForm}>
    <label htmlFor="live-session-notes">Notes partagées</label>
    <textarea id="live-session-notes" rows={6} maxLength={4000} value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Écrivez les points importants…" />
    {isMentor && <><label htmlFor="live-private-notes">Notes privées</label><textarea id="live-private-notes" rows={3} maxLength={4000} value={privateNotes} onChange={(event) => setPrivateNotes(event.target.value)} placeholder="Visibles uniquement par vous." /></>}
    <button type="button" disabled={pending} onClick={save}><Save size={14} />{pending ? 'Enregistrement…' : 'Enregistrer'}</button>
    {message && <span role="status">{message}</span>}
  </div>;
}
