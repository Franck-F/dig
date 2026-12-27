'use client';

import Link from 'next/link';
import { Bell } from '@/components/icons';
import { useEffect, useRef, useState } from 'react';
import { useFocusTrap } from '@/hooks/useFocusTrap';

export type NotificationPreview = {
  id: string;
  /** Pre-localised title rendered by the layout. */
  title: string;
  /** Optional body / preview line. */
  body?: string | null;
  /** Where clicking the row should navigate. */
  href?: string | null;
  /** ISO timestamp; rendered as a short relative label. */
  createdAt: string;
  /** True when this notification has not been read yet. */
  unread: boolean;
};

type Props = {
  /** Where the "Voir tout" link points (full notifications page). */
  notificationsHref: string;
  /** Aria-label for the bell button. */
  ariaLabel: string;
  /** Latest 5 notifications. */
  items: NotificationPreview[];
  /** Total unread count — drives the badge dot. */
  unreadCount: number;
  /** Locale-aware copy. */
  copy: {
    title: string;
    empty: string;
    seeAll: string;
    just: string; // "à l'instant"
    minutesAgo: string; // "il y a {n} min"
    hoursAgo: string; // "il y a {n} h"
    daysAgo: string; // "il y a {n} j"
    callStartedTitle?: string;
    callStartedBody?: string;
    joinCall?: string;
    dismissCall?: string;
  };
};

/**
 * Topbar notifications bell with a click-to-open popover.
 * - Bell is an inline SVG (no emoji), badge dot when unread > 0.
 * - Popover fetches nothing — items come pre-rendered from the server layout.
 * - Closes on outside click / Esc.
 */
export default function NotificationsBell({
  notificationsHref,
  ariaLabel,
  items,
  unreadCount,
  copy,
}: Props) {
  const [open, setOpen] = useState(false);
  const [liveUnreadCount, setLiveUnreadCount] = useState(unreadCount);
  const [callInvite, setCallInvite] = useState<{ id: string; sessionId: string; starterName: string | null } | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const seenCallIds = useRef(new Set<string>());
  // Focus trap on the bell popover (WCAG 2.4.3).
  const dialogRef = useFocusTrap<HTMLDivElement>(open);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!wrapperRef.current) return;
      if (!wrapperRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!notificationsHref.startsWith('/mentora')) return;
    let active = true;
    const poll = async () => {
      try {
        const response = await fetch('/api/mentora/notifications/unread-summary', { cache: 'no-store' });
        if (!response.ok) return;
        const data = await response.json() as {
          unreadCount?: number;
          callInvite?: { id: string; sessionId: string; starterName: string | null } | null;
        };
        if (!active) return;
        if (typeof data.unreadCount === 'number') setLiveUnreadCount(data.unreadCount);
        const invite = data.callInvite;
        if (invite && !seenCallIds.current.has(invite.id)) {
          seenCallIds.current.add(invite.id);
          const dismissed = window.sessionStorage.getItem(`mentora-call-invite:${invite.id}`);
          if (!dismissed) setCallInvite(invite);
        }
      } catch {
        // The server-rendered bell remains available when a poll cannot complete.
      }
    };
    void poll();
    const timer = window.setInterval(() => { void poll(); }, 10_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [notificationsHref]);

  const dismissCallInvite = () => {
    if (callInvite) window.sessionStorage.setItem(`mentora-call-invite:${callInvite.id}`, 'dismissed');
    setCallInvite(null);
  };

  return (
    <div ref={wrapperRef} style={{ position: 'relative' }}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        style={{
          width: 38,
          height: 38,
          borderRadius: 10,
          border: '1px solid var(--app-border)',
          background: 'var(--app-control)',
          color: 'var(--app-accent)',
          fontSize: 'var(--app-type-card-title)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
          cursor: 'pointer',
        }}
      >
        <Bell size={18} strokeWidth={1.8} aria-hidden />
        {liveUnreadCount > 0 && (
          <span
            aria-hidden
            style={{
              position: 'absolute',
              top: 6,
              right: 6,
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: 'var(--app-badge)',
              outline: '2px solid var(--app-control)',
            }}
          />
        )}
      </button>

      {open && (
        <div
          ref={dialogRef}
          role="dialog"
          aria-label={copy.title}
          style={{
            position: 'absolute',
            top: 'calc(100% + 10px)',
            right: 0,
            width: 'min(380px, 92vw)',
            maxHeight: 480,
            overflowY: 'auto',
            background: 'var(--app-surface)',
            color: 'var(--app-text)',
            border: '1px solid var(--app-border)',
            borderRadius: 16,
            zIndex: 50,
            padding: 8,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '8px 12px 10px',
              borderBottom: '1px solid var(--app-border)',
            }}
          >
            <strong style={{ fontSize: 'var(--app-type-card-title)', fontWeight: 700 }}>{copy.title}</strong>
            {liveUnreadCount > 0 && (
              <span
                style={{
                  fontSize: 'var(--app-type-overline)',
                  fontWeight: 700,
                  color: 'var(--app-badge)',
                  background: 'var(--app-accent-wash)',
                  border: '1px solid var(--app-border)',
                  padding: '2px 8px',
                  borderRadius: 999,
                }}
              >
                {liveUnreadCount > 99 ? '99+' : liveUnreadCount}
              </span>
            )}
          </div>

          {items.length === 0 ? (
            <div
              style={{
                padding: '28px 16px',
                textAlign: 'center',
                fontSize: 'var(--app-type-label)',
                color: 'var(--app-subtle)',
              }}
            >
              {copy.empty}
            </div>
          ) : (
            <ul style={{ listStyle: 'none', margin: 0, padding: 4 }}>
              {items.map((n) => {
                const Row: React.ElementType = n.href ? Link : 'div';
                const rowProps = n.href ? { href: n.href, onClick: () => setOpen(false) } : {};
                return (
                  <li key={n.id}>
                    <Row
                      {...(rowProps as Record<string, unknown>)}
                      style={{
                        display: 'flex',
                        gap: 10,
                        alignItems: 'flex-start',
                        padding: '10px 12px',
                        borderRadius: 10,
                        textDecoration: 'none',
                        color: 'inherit',
                        background: n.unread ? 'var(--app-accent-wash)' : 'transparent',
                      }}
                    >
                      <span
                        aria-hidden
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          background: n.unread ? 'var(--app-accent-solid)' : 'transparent',
                          marginTop: 7,
                          flexShrink: 0,
                        }}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 'var(--app-type-label)', fontWeight: n.unread ? 700 : 600 }}>{n.title}</div>
                        {n.body && (
                          <div
                            style={{
                              fontSize: 'var(--app-type-caption)',
                              color: 'var(--app-muted)',
                              marginTop: 2,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {n.body}
                          </div>
                        )}
                        <div
                          style={{
                            fontSize: 'var(--app-type-overline)',
                            color: 'var(--app-subtle)',
                            marginTop: 4,
                          }}
                        >
                          {formatRelative(n.createdAt, copy)}
                        </div>
                      </div>
                    </Row>
                  </li>
                );
              })}
            </ul>
          )}

          <div
            style={{
              padding: '8px 12px',
              borderTop: '1px solid var(--app-border)',
              marginTop: 4,
            }}
          >
            <Link
              href={notificationsHref}
              onClick={() => setOpen(false)}
              style={{
                display: 'block',
                textAlign: 'center',
                fontSize: 'var(--app-type-label)',
                fontWeight: 700,
                padding: '8px 10px',
                borderRadius: 10,
                color: 'var(--app-accent)',
                textDecoration: 'none',
                background: 'var(--app-accent-wash)',
              }}
            >
              {copy.seeAll} →
            </Link>
          </div>
        </div>
      )}

      {callInvite && (
        <aside
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            right: 20,
            bottom: 20,
            zIndex: 120,
            width: 'min(360px, calc(100vw - 32px))',
            padding: 16,
            border: '1px solid var(--app-border-strong, var(--app-border))',
            borderRadius: 'var(--app-radius-card, 16px)',
            background: 'var(--app-surface)',
            color: 'var(--app-text)',
            boxShadow: 'var(--app-shadow-card, 0 16px 40px rgb(23 20 44 / 18%))',
          }}
        >
          <button
            type="button"
            onClick={dismissCallInvite}
            aria-label={copy.dismissCall ?? 'Fermer l’invitation'}
            style={{ position: 'absolute', top: 8, right: 10, border: 0, background: 'transparent', color: 'var(--app-muted)', cursor: 'pointer' }}
          >×</button>
          <strong style={{ display: 'block', paddingRight: 20, fontSize: 'var(--app-type-card-title)' }}>{copy.callStartedTitle ?? 'Votre appel démarre'}</strong>
          <p style={{ margin: '6px 0 12px', color: 'var(--app-muted)', fontSize: 'var(--app-type-body-sm)' }}>
            {(copy.callStartedBody ?? '{name} vient de démarrer votre appel vidéo.').replace('{name}', callInvite.starterName || 'Votre partenaire')}
          </p>
          <Link
            href={`/mentora/dashboard/sessions/${callInvite.sessionId}/live`}
            onClick={dismissCallInvite}
            className="dz-btn dz-btn-primary dz-btn-sm"
          >
            {copy.joinCall ?? 'Rejoindre l’appel'}
          </Link>
        </aside>
      )}
    </div>
  );
}

function formatRelative(iso: string, copy: Props['copy']): string {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  const seconds = Math.max(0, Math.floor((Date.now() - t) / 1000));
  if (seconds < 60) return copy.just;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return copy.minutesAgo.replace('{n}', String(minutes));
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return copy.hoursAgo.replace('{n}', String(hours));
  const days = Math.floor(hours / 24);
  return copy.daysAgo.replace('{n}', String(days));
}
