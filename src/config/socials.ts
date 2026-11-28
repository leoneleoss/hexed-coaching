/**
 * Redes y contacto del coach (fuente: https://guns.lol/hexedd).
 * Edita aquí para cambiar enlaces; el sitio los toma de este archivo.
 */
export type SocialKey = 'twitch' | 'tiktok' | 'instagram' | 'x' | 'spotify';

export const SOCIALS: { eKey: SocialKey; strLabel: string; strHandle: string; strUrl: string }[] = [
  { eKey: 'twitch', strLabel: 'Twitch', strHandle: 'hexed_d', strUrl: 'https://twitch.tv/hexed_d' },
  { eKey: 'tiktok', strLabel: 'TikTok', strHandle: '@hexed_d', strUrl: 'https://tiktok.com/@hexed_d' },
  { eKey: 'instagram', strLabel: 'Instagram', strHandle: 'hexed_d', strUrl: 'https://instagram.com/hexed_d' },
  { eKey: 'x', strLabel: 'X', strHandle: '@Hexed_MX', strUrl: 'https://x.com/Hexed_MX' },
  { eKey: 'spotify', strLabel: 'Spotify', strHandle: 'Hexed', strUrl: 'https://open.spotify.com/user/1287451261' },
];

export const DISCORD_USERNAME = 'hexed_mx';
export const LINKTREE_URL = 'https://guns.lol/hexedd';
export const TWITCH_URL = 'https://twitch.tv/hexed_d';
