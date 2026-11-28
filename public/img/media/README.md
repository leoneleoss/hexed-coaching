# Imágenes del sitio (`public/img/media`)

Copia aquí tus imágenes con **el nombre exacto** de la tabla. Si una falta, el sitio muestra un respaldo (un emblema genérico, las iniciales o un marco con el logo de Twitch) y nunca una imagen rota.

Para ver qué tienes y qué falta, abre `http://localhost:3000/es/dev/media` con la app corriendo.

| Carpeta | Archivos | Dónde se ve | Formato recomendado |
|---|---|---|---|
| `backgrounds/` | `hero.jpg` | Fondo de la portada, detrás del título (se funde hacia el texto) | Arte de campeón horizontal, 1920×1080 o mayor |
| `backgrounds/` | `page.jpg` | Fondo fijo de todo el sitio, al 7 % de opacidad | Horizontal, oscuro, 1920×1080 |
| `backgrounds/` | `coach.jpg` | Fondo de la sección "El coach" | Horizontal, 1920×800 |
| `coach/` | `avatar.png` | Tu foto junto a "El coach: Hexed" | Cuadrada, 512×512 |
| `proof/` | `peak-2700lp.png`, `viktor-rank1.png`, `challenger-seasons.png`, `competitive.png` | Galería "Pruebas" en la sección del coach (se abren en tamaño completo al hacer clic). En el sitio publicado solo aparecen las que existan; para cambiar nombres o textos edita `PROOF_SHOTS` en `src/lib/media.ts` | Capturas de pantalla, 16:10 o similar |
| `twitch/` | `banner.jpg` | Imagen grande de la sección de Twitch | 16:9, 1280×720 |
| `twitch/` | `clip-1.jpg`, `clip-2.jpg`, `clip-3.jpg` | Miniaturas bajo el banner | 16:9, 640×360 |
| `ranks/` | `iron.png`, `bronze.png`, `silver.png`, `gold.png`, `platinum.png`, `emerald.png`, `diamond.png`, `master.png`, `grandmaster.png`, `challenger.png` | Escalera de rangos, reseñas, rango actual y objetivo del alumno | PNG transparente, cuadrado, 128×128 |
| `roles/` | `top.png`, `jungle.png`, `mid.png`, `adc.png`, `support.png` | Roles del coach, línea principal del alumno, historial de partidas | PNG transparente, cuadrado, 64×64 |
| `champions/` | `<Nombre>.png` (ej. `Ahri.png`, `LeeSin.png`, `KaiSa.png`) | Campeones más jugados e historial de partidas | Cuadrado, 120×120 |

Notas:

- **Campeones:** el nombre del archivo es el del campeón sin espacios, puntos ni apóstrofos y respetando mayúsculas (`Lee Sin` → `LeeSin.png`, `Kai'Sa` → `KaiSa.png`, `Dr. Mundo` → `DrMundo.png`).
- **Extensión:** respeta la de la tabla (`.png` o `.jpg`). Si tu archivo tiene otra, conviértelo o cambia la ruta en `src/lib/media.ts`.
- **Publicar en Vercel:** las imágenes deben estar en git (`git add public/img/media`) para que aparezcan en el sitio publicado.
- **Derechos:** usa solo imágenes que tengas derecho a publicar. El arte de League of Legends está sujeto a la política "Legal Jibber Jabber" de Riot Games.
