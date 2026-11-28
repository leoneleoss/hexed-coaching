import { LANE_ROLES, TIERS, type LaneRole, type Tier } from '@/domain/enums';

/**
 * Rutas de las imágenes que el coach agrega a mano en public/img/media.
 * Si un archivo falta, cada componente muestra un respaldo (nunca una imagen rota).
 * La lista completa con su estado se ve en /es/dev/media.
 */
export const MEDIA_ROOT = '/img/media';

export const MEDIA = {
  heroBackground: `${MEDIA_ROOT}/backgrounds/hero.jpg`,
  pageBackground: `${MEDIA_ROOT}/backgrounds/page.jpg`,
  coachBackground: `${MEDIA_ROOT}/backgrounds/coach.jpg`,
  coachAvatar: `${MEDIA_ROOT}/coach/avatar.png`,
  twitchBanner: `${MEDIA_ROOT}/twitch/banner.jpg`,
  arrTwitchClips: [1, 2, 3].map((n) => `${MEDIA_ROOT}/twitch/clip-${n}.jpg`),
} as const;

/** Capturas que respaldan el perfil del coach (sección "Pruebas"). Agrega o quita entradas aquí. */
export const PROOF_SHOTS: { strSrc: string; strCaptionEs: string; strCaptionEn: string }[] = [
  { strSrc: `${MEDIA_ROOT}/proof/peak-2700lp.png`, strCaptionEs: 'Pico de 2,700 LP, Rank 11', strCaptionEn: '2,700 LP peak, Rank 11' },
  { strSrc: `${MEDIA_ROOT}/proof/viktor-rank1.png`, strCaptionEs: 'Rank 1 de Viktor', strCaptionEn: 'Rank 1 Viktor' },
  { strSrc: `${MEDIA_ROOT}/proof/challenger-seasons.png`, strCaptionEs: 'Challenger desde la Season 12', strCaptionEn: 'Challenger since Season 12' },
  { strSrc: `${MEDIA_ROOT}/proof/competitive.png`, strCaptionEs: 'Experiencia en competitivo', strCaptionEn: 'Competitive experience' },
];

/** Lanes tal como las devuelve la Riot API (MIDDLE, BOTTOM, UTILITY) o como las guarda el perfil (MID, ADC, SUPPORT). */
const ROLE_ALIASES: Record<string, LaneRole> = { MIDDLE: 'MID', BOTTOM: 'ADC', UTILITY: 'SUPPORT' };

export function normalizeRole(strRole: string | null | undefined): LaneRole | null {
  if (!strRole) return null;
  const strUpper = strRole.toUpperCase();
  const eRole = ROLE_ALIASES[strUpper] ?? strUpper;
  return (LANE_ROLES as readonly string[]).includes(eRole) ? (eRole as LaneRole) : null;
}

export function rankEmblemSrc(eTier: Tier): string {
  return `${MEDIA_ROOT}/ranks/${eTier.toLowerCase()}.png`;
}

export function roleIconSrc(eRole: LaneRole): string {
  return `${MEDIA_ROOT}/roles/${eRole.toLowerCase()}.png`;
}

/** Nombre de archivo estilo Data Dragon: "Lee Sin" → LeeSin, "Kai'Sa" → KaiSa, "Dr. Mundo" → DrMundo. */
export function championFileName(strChampion: string): string {
  return strChampion.replace(/[^A-Za-z0-9]/g, '');
}

export function championIconSrc(strChampion: string): string {
  return `${MEDIA_ROOT}/champions/${championFileName(strChampion)}.png`;
}

/** Inventario para la página /dev/media. */
export function listMediaSlots(): { strGroup: string; strSrc: string; strUse: string }[] {
  return [
    { strGroup: 'backgrounds', strSrc: MEDIA.heroBackground, strUse: 'Fondo del hero (arte de campeón, horizontal, 1920×1080 o más)' },
    { strGroup: 'backgrounds', strSrc: MEDIA.pageBackground, strUse: 'Fondo general de la página (muy tenue)' },
    { strGroup: 'backgrounds', strSrc: MEDIA.coachBackground, strUse: 'Fondo de la sección "El coach"' },
    { strGroup: 'coach', strSrc: MEDIA.coachAvatar, strUse: 'Tu foto o avatar (cuadrado, 512×512)' },
    ...PROOF_SHOTS.map((s) => ({ strGroup: 'proof', strSrc: s.strSrc, strUse: `Prueba: ${s.strCaptionEs} (captura de pantalla, 16:10 o similar)` })),
    { strGroup: 'twitch', strSrc: MEDIA.twitchBanner, strUse: 'Banner del canal de Twitch (16:9)' },
    ...MEDIA.arrTwitchClips.map((s, i) => ({ strGroup: 'twitch', strSrc: s, strUse: `Miniatura de clip o stream ${i + 1} (16:9)` })),
    ...TIERS.map((e) => ({ strGroup: 'ranks', strSrc: rankEmblemSrc(e), strUse: `Emblema de rango ${e} (PNG transparente, cuadrado)` })),
    ...LANE_ROLES.map((e) => ({ strGroup: 'roles', strSrc: roleIconSrc(e), strUse: `Icono de línea ${e} (PNG transparente, cuadrado)` })),
  ];
}
