import 'server-only';
import { createSign } from 'node:crypto';

export type JaaSUser = {
  id: string;
  name: string;
};

type JaaSConfig = {
  appId: string;
  keyId: string;
  privateKey: string;
};

function encode(value: unknown): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

export function getJaasConfig(): JaaSConfig | null {
  const appId = process.env.JAAS_APP_ID ?? process.env.AppID;
  const keyId = process.env.JAAS_KEY_ID ?? process.env.APIKey;
  const privateKey = process.env.JAAS_PRIVATE_KEY?.replace(/\\n/g, '\n');
  if (!appId || !keyId || !privateKey) return null;
  if (!keyId.startsWith(`${appId}/`)) return null;
  if (!privateKey.startsWith('-----BEGIN PRIVATE KEY-----')) return null;
  return { appId, keyId, privateKey };
}

/** Create a short-lived JaaS JWT for one authenticated Mentora session member. */
export function createJaasJwt(
  config: JaaSConfig,
  room: string,
  user: JaaSUser,
  nowMs = Date.now(),
): string {
  const now = Math.floor(nowMs / 1000);
  const header = encode({ alg: 'RS256', kid: config.keyId, typ: 'JWT' });
  const payload = encode({
    aud: 'jitsi',
    iss: 'chat',
    sub: config.appId,
    room,
    iat: now,
    nbf: now - 5,
    exp: now + 2 * 60 * 60,
    context: {
      user: {
        id: user.id,
        name: user.name,
        moderator: true,
      },
      features: {
        livestreaming: false,
        'outbound-call': false,
        transcription: false,
        recording: false,
      },
      room: { regex: false },
    },
  });
  const unsigned = `${header}.${payload}`;
  const signer = createSign('RSA-SHA256');
  signer.update(unsigned);
  signer.end();
  return `${unsigned}.${signer.sign(config.privateKey).toString('base64url')}`;
}
