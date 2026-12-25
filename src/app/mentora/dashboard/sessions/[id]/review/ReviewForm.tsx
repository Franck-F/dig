'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useActionErrorMessage } from '@/lib/mentora/use-action-error';
import { postSessionReview } from '@/lib/actions/mentora/reviews';
import styles from './review.module.css';

type Labels = { rateLabel: string; starsAria: string; commentLabel: string; commentPlaceholder: string; isPublicLabel: string; skip: string; submit: string; submitting: string; appreciated: string; categories: string[]; ratingLabels: string[] };
export default function ReviewForm({ sessionId, labels }: { sessionId: string; labels: Labels }) {
  const router = useRouter();
  const errorMessage = useActionErrorMessage();
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [categories, setCategories] = useState<string[]>([]);
  const [isPublic, setIsPublic] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const selectedRating = rating || 5;

  function submit() {
    setError(null);
    startTransition(async () => {
      const details = categories.length ? `${labels.appreciated}: ${categories.join(', ')}` : '';
      const fullComment = [comment.trim(), details].filter(Boolean).join('\n\n');
      const result = await postSessionReview({ sessionId, rating: selectedRating, comment: fullComment || undefined, isPublic });
      if (result.status !== 'success') { setError(errorMessage(result.error)); return; }
      router.push(`/mentora/dashboard/sessions/${sessionId}`);
      router.refresh();
    });
  }

  function toggleCategory(category: string) {
    setCategories((current) => current.includes(category) ? current.filter((value) => value !== category) : [...current, category]);
  }

  return <div className={styles.fields}>
    <fieldset className={styles.rating}>
      <legend>{labels.rateLabel}</legend>
      <div className={styles.ratingOptions} role="radiogroup" aria-label={labels.starsAria}>
        {labels.ratingLabels.map((label, index) => {
          const value = index + 1;
          return <button key={value} type="button" role="radio" aria-checked={rating === value} aria-label={`${value} / 5`} onClick={() => setRating(value)} className={value <= selectedRating ? styles.starActive : styles.star}>
            <span aria-hidden="true">{value <= selectedRating ? '★' : '☆'}</span><small>{label}</small>
          </button>;
        })}
      </div>
    </fieldset>
    <label className={styles.comment}>{labels.commentLabel}<textarea value={comment} onChange={(event) => setComment(event.target.value)} placeholder={labels.commentPlaceholder} maxLength={2000} rows={4} /><small>{comment.length}/2000</small></label>
    <fieldset className={styles.categories}><legend>{labels.appreciated}</legend><div>{labels.categories.map((category) => <button key={category} type="button" aria-pressed={categories.includes(category)} onClick={() => toggleCategory(category)}>{category}</button>)}</div></fieldset>
    <label className={styles.public}><input type="checkbox" checked={isPublic} onChange={(event) => setIsPublic(event.target.checked)} />{labels.isPublicLabel}</label>
    {error && <p className={styles.error} role="alert">{error}</p>}
    <div className={styles.actions}><button type="button" className={styles.skip} disabled={pending} onClick={() => router.push('/mentora/dashboard/sessions')}>{labels.skip}</button><button type="button" className={styles.submit} disabled={pending} onClick={submit}>{pending ? labels.submitting : labels.submit} →</button></div>
  </div>;
}
