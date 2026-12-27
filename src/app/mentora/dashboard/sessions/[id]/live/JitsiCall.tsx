'use client';

import { useEffect, useRef, useState } from 'react';
import { Video } from '@/components/icons';
import styles from './live.module.css';

type JitsiApi = {
  addListener: (event: string, callback: (payload?: unknown) => void) => void;
  dispose: () => void;
};

declare global {
  interface Window {
    JitsiMeetExternalAPI?: new (domain: string, options: Record<string, unknown>) => JitsiApi;
  }
}

let apiScriptPromise: Promise<void> | null = null;

function loadJitsiApi(appId: string) {
  if (window.JitsiMeetExternalAPI) return Promise.resolve();
  if (apiScriptPromise) return apiScriptPromise;

  apiScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-jitsi-api]');
    const script = existing ?? document.createElement('script');
    const onLoad = () => resolve();
    const onError = () => reject(new Error('Impossible de charger le service vidéo.'));
    script.addEventListener('load', onLoad, { once: true });
    script.addEventListener('error', onError, { once: true });
    if (!existing) {
      script.src = `https://8x8.vc/${encodeURIComponent(appId)}/external_api.js`;
      script.async = true;
      script.dataset.jitsiApi = 'true';
      document.head.appendChild(script);
    }
  }).catch((error: unknown) => {
    apiScriptPromise = null;
    throw error;
  });

  return apiScriptPromise;
}

export default function JitsiCall({ sessionId, displayName }: { sessionId: string; displayName: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState('Préparation de la salle vidéo…');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let api: JitsiApi | null = null;

    const boot = async () => {
      try {
        const response = await fetch(`/api/mentora/sessions/${encodeURIComponent(sessionId)}/call-token`, { method: 'POST', cache: 'no-store' });
        const data = await response.json() as { appId?: string; room?: string; jwt?: string; error?: string };
        if (!response.ok || !data.appId || !data.room || !data.jwt) throw new Error(data.error || 'Impossible de préparer la salle vidéo.');
        await loadJitsiApi(data.appId);
        if (!active || !hostRef.current || !window.JitsiMeetExternalAPI) return;
        api = new window.JitsiMeetExternalAPI('8x8.vc', {
          roomName: `${data.appId}/${data.room}`,
          jwt: data.jwt,
          parentNode: hostRef.current,
          width: '100%',
          height: '100%',
          userInfo: { displayName },
          configOverwrite: { prejoinPageEnabled: true, startWithAudioMuted: true, startWithVideoMuted: true },
          interfaceConfigOverwrite: { DEFAULT_LANGUAGE: 'fr' },
        });
        api.addListener('videoConferenceJoined', () => setStatus('Vous êtes dans la salle vidéo.'));
        api.addListener('videoConferenceLeft', () => setStatus('Vous avez quitté la salle vidéo.'));
        api.addListener('readyToClose', () => setStatus('La salle vidéo est terminée.'));
        api.addListener('cameraError', () => setError('La caméra est inaccessible. Vérifiez les autorisations de votre navigateur.'));
        api.addListener('micError', () => setError('Le microphone est inaccessible. Vérifiez les autorisations de votre navigateur.'));
        setStatus('Salle vidéo prête. Votre caméra et votre microphone sont coupés.');
      } catch (cause) {
        if (active) setError(cause instanceof Error && cause.message ? cause.message : 'La salle vidéo ne peut pas être chargée. Vérifiez votre connexion puis actualisez cette page.');
      }
    };
    void boot();

    return () => {
      active = false;
      api?.dispose();
    };
  }, [displayName, sessionId]);

  return <section className={styles.callCard} aria-label="Salle vidéo Mentora">
    <div className={styles.callFrame} ref={hostRef} />
    <div className={styles.callControls}>
      <span><Video size={15} />{error ? 'Connexion vidéo indisponible' : status}</span>
      {error && <button type="button" onClick={() => window.location.reload()}>Réessayer</button>}
    </div>
    <p className={styles.callNotice} role={error ? 'alert' : 'status'}>{error ?? 'Votre caméra et votre microphone démarrent coupés. Activez-les depuis les commandes de la salle.'}</p>
  </section>;
}
