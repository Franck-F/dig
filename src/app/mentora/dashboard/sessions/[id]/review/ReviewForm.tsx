'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { postSessionReview } from '@/lib/actions/mentora/reviews';
import { useActionErrorMessage } from '@/lib/mentora/use-action-error';
import styles from './review.module.css';

type Labels = { rateLabel: string; starsAria: string; commentLabel: string; commentPlaceholder: string; isPublicLabel: string; skip: string; submit: string; submitting: string };

export default function ReviewForm({ sessionId, labels }: { sessionId: string; labels: Labels }) {
  const router = useRouter();
  const errorMessage = useActionErrorMessage();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await postSessionReview({ sessionId, rating, comment: comment || undefined, isPublic });
      if (result.status !== 'success') { setError(errorMessage(result.error)); return; }
      router.push(`/mentora/dashboard/sessions/${sessionId}`);
      router.refresh();
    });
  }

  return <div className={styles.fields}>
    <fieldset className={styles.rating}>
      <legend>{labels.rateLabel}</legend>
      <div role="radiogroup" aria-label={labels.starsAria}>
        {[1, 2, 3, 4, 5].map((value) => <button key={value} type="button" role="radio" aria-checked={rating === value} aria-label={`${value} / 5`} onClick={() => setRating(value)} className={value <= rating ? styles.starActive : styles.star}>{value <= rating ? '★' : '☆'}</button>)}
      </div>
      <span>{rating} / 5</span>
    </fieldset>
    <label className={styles.comment}>{labels.commentLabel}<textarea value={comment} onChange={(event) => setComment(event.target.value)} placeholder={labels.commentPlaceholder} maxLength={2000} rows={5} /></label>
    <label className={styles.public}><input type="checkbox" checked={isPublic} onChange={(event) => setIsPublic(event.target.checked)} />{labels.isPublicLabel}</label>
    {error && <p className={styles.error} role="alert">{error}</p>}
    <div className={styles.actions}><button type="button" className={styles.skip} disabled={pending} onClick={() => router.push('/mentora/dashboard/sessions')}>{labels.skip}</button><button type="button" className={styles.submit} disabled={pending} onClick={submit}>{pending ? labels.submitting : labels.submit} →</button></div>
  </div>;
}
