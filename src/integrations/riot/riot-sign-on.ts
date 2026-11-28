import { randomBytes } from 'node:crypto';

/**
 * Riot Sign-On (OAuth 2.0 / OIDC) — HC-SRS-ATH-03.
 * Requiere una aplicación aprobada por Riot (RSO_CLIENT_ID / RSO_CLIENT_SECRET).
 * Mientras no exista aprobación, la vinculación usa Riot ID + PUUID (account-v1).
 */
const RSO_AUTHORIZE_URL = 'https://auth.riotgames.com/authorize';
const RSO_TOKEN_URL = 'https://auth.riotgames.com/token';

export interface RsoConfig {
  strClientId: string;
  strClientSecret: string;
  strRedirectUri: string;
}

export function createRsoState(): string {
  return randomBytes(24).toString('base64url');
}

export function buildRsoAuthorizeUrl(objConfig: RsoConfig, strState: string): string {
  const objUrl = new URL(RSO_AUTHORIZE_URL);
  objUrl.searchParams.set('client_id', objConfig.strClientId);
  objUrl.searchParams.set('redirect_uri', objConfig.strRedirectUri);
  objUrl.searchParams.set('response_type', 'code');
  objUrl.searchParams.set('scope', 'openid offline_access cpid');
  objUrl.searchParams.set('state', strState);
  return objUrl.toString();
}

/** Intercambia el código por tokens y obtiene la cuenta (PUUID, Riot ID) del usuario autenticado. */
export async function exchangeRsoCode(
  objConfig: RsoConfig,
  strCode: string,
  strRegion: string,
  fnFetch: typeof fetch = fetch,
): Promise<{ strPuuid: string; strGameName: string; strTagLine: string }> {
  const strBasic = Buffer.from(`${objConfig.strClientId}:${objConfig.strClientSecret}`).toString('base64');
  const objTokenRes = await fnFetch(RSO_TOKEN_URL, {
    method: 'POST',
    headers: { Authorization: `Basic ${strBasic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code: strCode, redirect_uri: objConfig.strRedirectUri }),
  });
  if (!objTokenRes.ok) throw new Error(`RSO token exchange falló (${objTokenRes.status}).`);
  const { access_token: strAccessToken } = (await objTokenRes.json()) as { access_token: string };
  const objMeRes = await fnFetch(`https://${strRegion}.api.riotgames.com/riot/account/v1/accounts/me`, {
    headers: { Authorization: `Bearer ${strAccessToken}` },
  });
  if (!objMeRes.ok) throw new Error(`RSO accounts/me falló (${objMeRes.status}).`);
  const objMe = (await objMeRes.json()) as { puuid: string; gameName: string; tagLine: string };
  return { strPuuid: objMe.puuid, strGameName: objMe.gameName, strTagLine: objMe.tagLine };
}
