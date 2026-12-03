# Mega Flow / Mega Studio

Sistema para producir videos verticales (`9:16`, `1080×1920`, `30 FPS`) estilo *Mega Explains* listos para YouTube Shorts, TikTok, Instagram Reels y Facebook Reels.

Originalmente diseñado como un CLI dependiente de APIs de pago ([arquitectura original](docs/arquitectura_pipeline_mega_explains.md)), el proyecto evolucionó hacia **Mega Studio**, un panel web local multiproyecto con enfoque *local-first* (Prompt Maestro 6-en-1 *copy-paste*, Whisper local gratuito, automatización de Google Flow vía Playwright, música instrumental local con ACE-Step 1.5 y motor de renderizado avanzado en Remotion), manteniendo compatibilidad opcional con Gemini API y OpenAI API.

## Documentación del Proyecto

* **[Estado completo del proyecto y pendientes](docs/ESTADO_PROYECTO.md):** arquitectura actual, flujo end-to-end, detalle técnico de todos los módulos implementados, cronología de los 54 commits e inventario priorizado de cosas pendientes y deuda técnica.
* **[Especificación de arquitectura original](docs/arquitectura_pipeline_mega_explains.md):** documento de diseño inicial del pipeline.

## Inicio Rápido

```bash
npm install
# Opcional, si usas automatización de Google Flow en un entorno nuevo:
npx playwright install chromium

# Levantar el panel web Mega Studio (http://localhost:3000)
npm run panel
```

### Otros scripts disponibles

* `npm run dev [transcribe|direct|images|render|all]` — Ejecuta el pipeline CLI sobre el proyecto activo.
* `npm run typecheck` — Verifica los tipos TypeScript (`tsc --noEmit`).
* `npm run build` — Compila `src/` en `dist/`.

### Variables de entorno

Copia `.env.example` a `.env` solo si deseas personalizar modelos, puertos o activar APIs externas opcionales (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `ACESTEP_*`, `FLOW_CONCURRENCY`, y credenciales futuras de `R2_*` / `PUBLISHER_*` para el Paso 5).
