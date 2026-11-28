-- Quita del titular y la biografía los datos que ya muestran los recuadros del perfil
-- (Season 12, 2,700 LP, Rank 11, rank 1 de Viktor). Ver src/db/coach-profile-content.ts.
UPDATE "coach_profiles" SET
  "headline_es" = $hx$Especialista en Viktor y en todo el carril central.$hx$,
  "headline_en" = $hx$Viktor specialist who knows the whole mid lane.$hx$,
  "bio_es" = $hx$En las sesiones revisamos tus replays, detectamos los patrones que te cuestan partidas y salimos con un plan concreto: manejo de oleadas, prioridad de línea, rotaciones con tu jungla y decisiones de medio juego. Si juegas soporte, también trabajamos visión y roaming.$hx$,
  "bio_en" = $hx$In sessions we review your replays, find the patterns that lose you games and leave with a concrete plan: wave management, lane priority, rotations with your jungler and mid-game decisions. If you play support, we also work on vision and roaming.$hx$
WHERE "handle" = 'Hexed';
