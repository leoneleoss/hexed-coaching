ALTER TABLE "coach_profiles" ADD COLUMN "secondary_roles" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "coach_profiles" ADD COLUMN "challenger_since_season" integer;--> statement-breakpoint
ALTER TABLE "coach_profiles" ADD COLUMN "peak_ladder_rank" integer;--> statement-breakpoint
ALTER TABLE "coach_profiles" ADD COLUMN "signature_champion" text;--> statement-breakpoint
-- Datos del perfil de Hexed (ver src/db/coach-profile-content.ts). Aplica a bases ya sembradas, incluida producción.
UPDATE "coach_profiles" SET
  "headline_es" = $hx$Challenger desde la Season 12. Especialista en Viktor y en todo el carril central.$hx$,
  "headline_en" = $hx$Challenger since Season 12. Viktor specialist who knows the whole mid lane.$hx$,
  "bio_es" = $hx$Juego en Challenger desde la Season 12 y mi pico fue de 2,700 LP, en el puesto 11 de la clasificación. He sido rank 1 de Viktor en varias ocasiones, pero no solo enseño a un campeón: mi paso por el competitivo, entrenando con coaches y jugadores de muy alto nivel, me dio dominio de todo el pool de mid.

En las sesiones revisamos tus replays, detectamos los patrones que te cuestan partidas y salimos con un plan concreto: manejo de oleadas, prioridad de línea, rotaciones con tu jungla y decisiones de medio juego. Si juegas soporte, mi rol secundario, también trabajamos visión y roaming.$hx$,
  "bio_en" = $hx$I have been in Challenger since Season 12, peaking at 2,700 LP and rank 11 on the ladder. I have been the rank 1 Viktor several times, but I do not only teach one champion: my time in competitive play, training with very high-level coaches and players, gave me command of the whole mid lane pool.

In sessions we review your replays, find the patterns that lose you games and leave with a concrete plan: wave management, lane priority, rotations with your jungler and mid-game decisions. If you play support, my secondary role, we also work on vision and roaming.$hx$,
  "peak_rank" = 'Challenger',
  "peak_lp" = 2700,
  "peak_ladder_rank" = 11,
  "challenger_since_season" = 12,
  "years_challenger" = 5,
  "main_roles" = '["MID"]'::jsonb,
  "secondary_roles" = '["SUPPORT"]'::jsonb,
  "signature_champion" = 'Viktor',
  "channels" = '{"twitch":"https://twitch.tv/hexed_d","x":"https://x.com/Hexed_MX"}'::jsonb
WHERE "handle" = 'Hexed';
