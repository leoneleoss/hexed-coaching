/**
 * Perfil público de Hexed. El seed lo inserta y las migraciones 0002 y 0003 lo aplican a bases
 * ya sembradas (incluida producción); si cambias un texto aquí, crea otra migración
 * de datos para que llegue a las bases existentes.
 */
export const COACH_PROFILE_CONTENT = {
  handle: 'Hexed',
  headlineEs: 'Especialista en Viktor y en todo el carril central.',
  headlineEn: 'Viktor specialist who knows the whole mid lane.',
  bioEs:
    'En las sesiones revisamos tus replays, detectamos los patrones que te cuestan partidas y salimos con un plan concreto: manejo de oleadas, prioridad de línea, rotaciones con tu jungla y decisiones de medio juego. Si juegas soporte, también trabajamos visión y roaming.',
  bioEn:
    'In sessions we review your replays, find the patterns that lose you games and leave with a concrete plan: wave management, lane priority, rotations with your jungler and mid-game decisions. If you play support, we also work on vision and roaming.',
  peakRank: 'Challenger',
  peakLp: 2700,
  peakLadderRank: 11,
  challengerSinceSeason: 12,
  yearsChallenger: 5,
  mainRoles: ['MID'],
  secondaryRoles: ['SUPPORT'],
  signatureChampion: 'Viktor',
  channels: { twitch: 'https://twitch.tv/hexed_d', x: 'https://x.com/Hexed_MX' },
} as const;
