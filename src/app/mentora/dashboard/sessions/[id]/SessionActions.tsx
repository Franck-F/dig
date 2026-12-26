'use client';

import { useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { Bold, Italic, List, ListOrdered, Save } from '@/components/icons';
import { useActionErrorMessage } from '@/lib/mentora/use-action-error';
import { cancelSession, completeSession, addSessionNotes, rescheduleSession } from '@/lib/actions/mentora/sessions';
import styles from './session-actions.module.css';

type Props = { sessionId: string; status: string; isMentor: boolean; isMentee: boolean; canComplete: boolean; canReview: boolean; sharedNotes: string; privateNotes: string; meetingUrl: string | null };

export default function SessionActions({ sessionId, status, isMentor, isMentee, canComplete, canReview, sharedNotes: initialShared, privateNotes: initialPrivate }: Props) {
  const t = useTranslations('mentora.sessions.detail');
  const tError = useActionErrorMessage();
  const router = useRouter();
  const editor = useRef<HTMLTextAreaElement>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [shared, setShared] = useState(initialShared);
  const [priv, setPriv] = useState(initialPrivate);
  const [showCancel, setShowCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [showReschedule, setShowReschedule] = useState(false);
  const [newDate, setNewDate] = useState('');
  const isScheduled = status === 'SCHEDULED';

  function safeCall(fn: () => Promise<unknown>, after?: () => void) {
    setError(null);
    startTransition(async () => {
      try { await fn(); after?.(); router.refresh(); }
      catch (e) { setError(e instanceof Error ? e.message : 'Erreur'); }
    });
  }

  function insertText(before: string, after = '') {
    const node = editor.current;
    if (!node) return;
    const start = node.selectionStart;
    const end = node.selectionEnd;
    const selected = shared.slice(start, end) || 'texte';
    const next = `${shared.slice(0, start)}${before}${selected}${after}${shared.slice(end)}`;
    setShared(next);
    requestAnimationFrame(() => { node.focus(); node.setSelectionRange(start + before.length, start + before.length + selected.length); });
  }

  return <div className={styles.workspace}>
    <div className={styles.editor}>
      <div className={styles.toolbar} role="toolbar" aria-label="Mise en forme des notes">
        <button type="button" title="Gras" aria-label="Gras" onClick={() => insertText('**', '**')}><Bold size={15} /></button>
        <button type="button" title="Italique" aria-label="Italique" onClick={() => insertText('_', '_')}><Italic size={15} /></button>
        <span aria-hidden="true" />
        <button type="button" title="Liste à puces" aria-label="Liste à puces" onClick={() => insertText('• ')}><List size={15} /></button>
        <button type="button" title="Liste numérotée" aria-label="Liste numérotée" onClick={() => insertText('1. ')}><ListOrdered size={15} /></button>
      </div>
      <textarea ref={editor} aria-label={t('notesShared')} rows={6} value={shared} onChange={(event) => setShared(event.target.value)} maxLength={4000} placeholder="Écrivez les notes de votre session ici…" />
      <div className={styles.editorFooter}><span>{shared.length}/4000</span><button type="button" onClick={() => safeCall(() => addSessionNotes({ sessionId, sharedNotes: shared, ...(isMentor ? { mentorNotesPrivate: priv } : {}) }))} disabled={pending}><Save size={14} />{pending ? 'Enregistrement…' : t('notesSave')}</button></div>
    </div>

    {isMentor && <label className={styles.privateNotes}>{t('notesPrivate')}<textarea rows={3} value={priv} onChange={(event) => setPriv(event.target.value)} maxLength={4000} placeholder="Ces notes ne sont visibles que par vous." /></label>}

    <div className={styles.actionRow}>
      {isScheduled && <>
        <button type="button" className={styles.outline} disabled={pending} onClick={() => setShowReschedule(true)}>{t('rescheduleCta')}</button>
        <button type="button" className={styles.outline} disabled={pending} onClick={() => setShowCancel(true)}>{t('cancelCta')}</button>
      </>}
      {canComplete && <button type="button" className={styles.primary} onClick={() => safeCall(() => completeSession({ sessionId }))} disabled={pending}>{t('completeCta')}</button>}
      {canReview && <Link className={styles.primary} href={`/mentora/dashboard/sessions/${sessionId}/review`}>{t('reviewCta')} →</Link>}
      {status === 'COMPLETED' && isMentee && <Link className={styles.outline} href={`/mentora/dashboard/sessions/${sessionId}/review`}>Voir mon avis</Link>}
    </div>

    {showCancel && <div className={styles.dialog}><strong>{t('cancelDialog.title')}</strong><label htmlFor={`cancel-reason-${sessionId}`}>{t('cancelDialog.reasonLabel')}</label><textarea id={`cancel-reason-${sessionId}`} rows={2} minLength={5} maxLength={500} value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} /><div><button type="button" className={styles.outline} onClick={() => setShowCancel(false)} disabled={pending}>Retour</button><button type="button" className={styles.danger} onClick={() => safeCall(() => cancelSession({ sessionId, reason: cancelReason.trim() }), () => setShowCancel(false))} disabled={pending || cancelReason.trim().length < 5}>{t('cancelDialog.submit')}</button></div></div>}
    {showReschedule && <div className={styles.dialog}><strong>{t('rescheduleDialog.title')}</strong><label htmlFor={`reschedule-${sessionId}`}>{t('rescheduleDialog.newDateLabel')}</label><input id={`reschedule-${sessionId}`} type="datetime-local" value={newDate} onChange={(event) => setNewDate(event.target.value)} /><div><button type="button" className={styles.outline} onClick={() => setShowReschedule(false)} disabled={pending}>Retour</button><button type="button" className={styles.primary} onClick={() => safeCall(() => rescheduleSession({ sessionId, newScheduledAtIso: new Date(newDate).toISOString() }), () => setShowReschedule(false))} disabled={pending || !newDate}>{t('rescheduleDialog.submit')}</button></div></div>}
    {error && <p className={styles.error} role="alert">{tError(error)}</p>}
  </div>;
}
