# Documentación Integral del Proyecto: Mega Flow / Mega Studio

> [!NOTE]
> Este documento consolida la visión, arquitectura actual, trabajo realizado (54 commits en `main` entre el 15 y el 18 de noviembre de 2026) y las tareas pendientes o deuda técnica de **Mega Flow** (`pmmc29/mega-flow`), comparándolo frente a la especificación original en [arquitectura_pipeline_mega_explains.md](./arquitectura_pipeline_mega_explains.md).

---

## 1. Resumen Ejecutivo y Evolución del Proyecto

**Mega Flow / Mega Studio** es un sistema de producción audiovisual orientado a crear **videos verticales (`9:16`, `1080×1920`, `30 FPS`)** de alto ritmo y retención —estilo *Mega Explains*— listos para YouTube Shorts, TikTok, Instagram Reels y Facebook Reels.

### El pivote arquitectónico clave
El proyecto nació a partir de una especificación CLI lineal que dependía al 100 % de APIs de pago (OpenAI Whisper, Gemini API para guion y storyboard, Nano Banana Pro / 2.1 vía Gemini para imágenes, Cloudflare R2 y Postiz). Sin embargo, durante el desarrollo se realizó un **pivote hacia un panel web local ("Mega Studio") con enfoque *local-first* y costo cero obligatorio en APIs**, manteniendo la compatibilidad opcional con Gemini API y OpenAI API:

1. **Orquestación visual multiproyecto:** en lugar de operar solo desde terminal sobre una única carpeta raíz, se construyó un servidor Express con un panel web completo y aislamiento por proyecto bajo `projects/<slug>/`.
2. **Prompt Maestro 6-en-1 (sin API de texto obligatoria):** el usuario genera un prompt optimizado para retención, lo ejecuta en su LLM externo favorito (ChatGPT, Claude, Gemini Web) y pega una única respuesta con 6 bloques (`GUION_LIMPIO`, `ELEVENLABS`, `REMOTION_JSON`, `FLOW_VISUAL`, `MUSICA_PROMPT`, `STORYBOARD_JSON`) que configura todo el episodio de una vez.
3. **Audio y transcripción gratuitos en local:** se integró **Whisper local** (`@huggingface/transformers` con `onnx-community/whisper-small` cuantizado a `q8`), enriquecido con un alineador dinámico contra el guion limpio para conservar ortografía y puntuación exactas.
4. **Imágenes con Google Flow vía Playwright (y fallback Gemini API):** además del módulo original de `@google/genai`, se construyó un motor de automatización en **Google Flow** (`labs.google/fx/tools/flow`) en una sola pestaña con cola en vuelo configurable y carga única de `character_ref.png`.
5. **Música instrumental local con ACE-Step 1.5:** se añadió gestión y generación de pistas instrumentales locales directamente desde el panel, ajustando la duración al voiceover con un colchón automático.
6. **Motor de edición Remotion muy por encima de la especificación inicial:** pasó de Ken Burns básico y subtítulos simples a incluir 8 transiciones, 4 estilos/fuentes/animaciones de subtítulos, 5 *color grades*, grano fílmico, degradado inferior, barra de progreso, *hook badge*, *audio ducking* dinámico y modo de vista previa rápida.

### Comparativa: Especificación Original vs. Estado Actual

| Área / Módulo | Especificación Original | Estado Actual en `pmmc29/mega-flow` | Estado |
| :--- | :--- | :--- | :--- |
| **Interfaz y Orquestación** | CLI lineal (`src/index.ts`) sobre carpetas únicas | Panel web **Mega Studio** ([server.ts](../src/server.ts) + [index.html](../public/index.html)) multiproyecto (`projects/<slug>/`) + CLI heredado ([index.ts](../src/index.ts)) | Evolucionado |
| **Guion y Storyboard** | `sceneDirector.ts` con Gemini 2.5 Flash | **Prompt Maestro 6-en-1** configurable en `Config. Global` ([formatConfig.ts](../src/services/formatConfig.ts), [scriptGenerator.ts](../src/services/scriptGenerator.ts)) + [sceneDirector.ts](../src/services/sceneDirector.ts) opcional | Evolucionado |
| **Transcripción / Timestamps** | OpenAI Whisper (`whisper-1`) | **Whisper local gratuito** (`q8`) + alineación Needleman-Wunsch con guion + timestamps estimados para vista previa + editor manual en UI + opción OpenAI ([transcriber.ts](../src/services/transcriber.ts)) | Evolucionado |
| **Generación de Imágenes** | API Gemini (`gemini-3-pro-image-preview` y `2.5-flash-image`) | **Automatización Google Flow** vía Playwright en 1 pestaña/cola pipelined ([flowBatchGenerator.ts](../src/services/flowBatchGenerator.ts)) + subida manual/lote + [imageGenerator.ts](../src/services/imageGenerator.ts) opcional | Evolucionado |
| **Música de Fondo** | Archivo estático `assets/brand/bg_music.mp3` | Servicio local **ACE-Step 1.5** arrancable desde el panel + conversión WAV a MP3 + colchón de duración + fallback proyecto/marca ([musicGenerator.ts](../src/services/musicGenerator.ts)) | Evolucionado |
| **Renderizado Remotion** | `1080×1920`, Ken Burns simple, subtítulos básicos y música fija al 12 % | Presets por tono, 8 transiciones, crossfade, 4 estilos/fuentes/animaciones de subtítulos, ducking, fade-out, film grain, color grade, vista previa `540×960` ([MainComposition.tsx](../src/remotion/MainComposition.tsx)) | Implementado y ampliado |
| **Almacenamiento R2 / S3** | `storageUploader.ts` (Cloudflare R2 / AWS S3) | Solo variables reservadas en [.env.example](../.env.example#L19-L24); sin SDK ni código | **Pendiente** |
| **Publicación Multiplataforma** | `socialPublisher.ts` (Postiz / Upload-Post para YT, TikTok, IG, FB) | Solo variables reservadas en [.env.example](../.env.example#L26-L32); sin código ni UI | **Pendiente** |

---

## 2. Arquitectura Actual y Flujo End-to-End

### Diagrama de Flujo Completo

```mermaid
flowchart TD
    A["Config. Global (config/global_formats.json) y Proyecto Aislado (projects/slug)"] --> B["Generador Prompt Maestro 6-en-1"]
    B --> C["LLM Externo: ChatGPT / Claude / Gemini Web"]
    C --> D["Importador 6-en-1 en Paso 1 (parseUnifiedScriptBundle)"]

    D --> E1["GUION_LIMPIO y ELEVENLABS"]
    D --> E2["STORYBOARD_JSON y FLOW_VISUAL"]
    D --> E3["MUSICA_PROMPT"]
    D --> E4["REMOTION_JSON"]

    E1 --> F1["Locucion externa en ElevenLabs -> voiceover.mp3"]
    F1 -->|Con audio| G1["Whisper Local + Alineacion Guion + Sync Storyboard"]
    E1 -->|Sin audio| G2["Timestamps estimados del guion (Vista Previa)"]

    E2 --> H1["Google Flow via Playwright (1 pestaña / cola en vuelo) o Subida Manual"]
    E2 -.->|Opcional con API| H2["Gemini API: Nano Banana Pro / 2.1"]

    E3 --> I1["ACE-Step 1.5 Local (WAV -> MP3 con colchon) o Pista Manual"]

    G1 --> J["Remotion VideoRenderer (1080x1920 HD o 540x960 Preview)"]
    G2 --> J
    H1 --> J
    H2 --> J
    I1 --> J
    E4 --> J

    J --> K["output/final_video.mp4 (Reproductor + Descarga MP4)"]
    K -.-> L["PENDIENTE Paso 5a: storageUploader (Cloudflare R2 / S3)"]
    L -.-> M["PENDIENTE Paso 5b: socialPublisher (YT Shorts, TikTok, IG, FB)"]
```

### Stack Tecnológico Real
Según [package.json](../package.json), el entorno real utiliza:

* **Runtime y Backend:** Node.js 22+, TypeScript 5.7 (`tsx` en ejecución directa, `ESM` con `NodeNext`), **Express 5** (`^5.3.0`) y **Multer** (`^2.5.0`) para subidas hasta 100 MB.
* **Frontend:** HTML5 + CSS3 + JavaScript ES Modules puro ([index.html](../public/index.html), [app.js](../public/app.js), [styles.css](../public/styles.css)), sin framework de build en el cliente.
* **Transcripción y Audio:** `@huggingface/transformers` (`^4.3.2`) ejecutando `onnx-community/whisper-small` (`dtype: "q8"`), decodificado mediante `ffmpeg-static` (`^5.3.0`). Soporte opcional para `openai` (`^4.77.0`).
* **Automatización de Escenas:** `playwright` (`^1.65.1`) con contexto persistente Chromium/Chrome/Brave para operar Google Flow; `p-limit` (`^6.2.0`) y `@google/genai` (`^1.0.0`) para el modo API opcional.
* **Motor de Video:** **Remotion 4** (`remotion`, `@remotion/cli`, `@remotion/renderer` en `^4.0.543`, además de `@remotion/bundler`) sobre **React 19** (`^19.3.1`).
* **Música Local Externa:** servicio Python **ACE-Step 1.5** (`uv run acestep-api` en `http://127.0.0.1:8001`), controlado y consumido vía HTTP desde Node y convertido a MP3 con `ffmpeg-static`.

### Estructura Real del Repositorio (~10,413 líneas de código)

* **Orquestación y Configuración:**
  * [server.ts](../src/server.ts) (1,549 líneas): servidor Express, API REST de proyectos/formatos/subidas/ejecución, gestión de estado de trabajos en memoria (`jobState`) y logs en tiempo real.
  * [index.ts](../src/index.ts) (64 líneas): orquestador CLI legacy (`transcribe | direct | images | render | all`).
  * [projectManager.ts](../src/config/projectManager.ts) (271 líneas): creación, listado, selección, eliminación y migración de proyectos aislados.
  * [styleConfig.ts](../src/config/styleConfig.ts) (52 líneas): rutas base, resolución `1080×1920` a `30 FPS`, zonas seguras, modelos por defecto y *style anchor*.
  * [pipeline.ts](../src/types/pipeline.ts) (106 líneas): contratos TypeScript de storyboard, timestamps, módulos del prompt y `RemotionVisualConfig`.
* **Servicios Core (`src/services/`):**
  * [formatConfig.ts](../src/services/formatConfig.ts) (506 líneas): esquemas modulares globales/por proyecto y plantilla completa de cada bloque.
  * [scriptGenerator.ts](../src/services/scriptGenerator.ts) (510 líneas): constructor del Prompt Maestro, parser del bloque 6-en-1, sanitizador de guion limpio y generador de prompts de ElevenLabs y música.
  * [transcriber.ts](../src/services/transcriber.ts) (421 líneas): Whisper local/OpenAI, alineador Needleman-Wunsch con el guion y generador de timestamps estándar.
  * [sceneDirector.ts](../src/services/sceneDirector.ts) (198 líneas): generación de storyboard vía Gemini API y función `syncStoryboardToDuration`.
  * [flowBatchGenerator.ts](../src/services/flowBatchGenerator.ts) (1,239 líneas): automatización de Google Flow vía Playwright.
  * [imageGenerator.ts](../src/services/imageGenerator.ts) (134 líneas): generación alternativa de imágenes vía `@google/genai`.
  * [musicGenerator.ts](../src/services/musicGenerator.ts) (462 líneas): arranque/parada del proceso ACE-Step 1.5, cálculo de duración de audio y generación/conversión WAV→MP3.
  * [videoRenderer.ts](../src/services/videoRenderer.ts) (176 líneas): staging temporal, bundling Webpack de Remotion y renderizado atómico.
* **Composición Remotion (`src/remotion/`):**
  * [index.ts](../src/remotion/index.ts) (4 líneas), [Root.tsx](../src/remotion/Root.tsx) (56 líneas), [presets.ts](../src/remotion/presets.ts) (286 líneas), [MainComposition.tsx](../src/remotion/MainComposition.tsx) (311 líneas), [AnimatedScene.tsx](../src/remotion/components/AnimatedScene.tsx) (177 líneas), [DynamicCaptions.tsx](../src/remotion/components/DynamicCaptions.tsx) (299 líneas).
* **Interfaz Web (`public/`):**
  * [index.html](../public/index.html) (691 líneas), [app.js](../public/app.js) (1,817 líneas), [styles.css](../public/styles.css) (1,560 líneas).

### Modelo de Aislamiento en Disco

* **Por proyecto (`projects/<slug>/`, ignorado en Git):**
  * `project.json`: metadatos (`slug`, `name`, `tone`, `durationSeconds`, timestamps).
  * `formats.json`: overrides por proyecto (donde se guardan el `characterPrefix` de `flow_visual` y el `template` musical importados del bloque 6-en-1).
  * `input/`: `script.txt`, `voiceover.mp3`, `bg_music.mp3` (específico del proyecto).
  * `workspace/`: `timestamps.json`, `storyboard.json`, `script_elevenlabs.txt`, `remotion_style.json`, `scenes/scene_001.png`...
  * `output/`: `final_video.mp4`.
* **Globales (compartidos entre proyectos):**
  * `assets/brand/`: `character_ref.png`, `watermark.png`, `bg_music.mp3` (música de respaldo).
  * `config/global_formats.json`: overrides globales editados desde la pestaña **Config. Global**.
  * `.mega-flow-profile/`: perfil persistente de navegador Chromium para conservar la sesión autenticada en Google Flow.
  * `ACE-Step-1.5/`: carpeta por defecto (ignorada en Git) donde se busca el servicio local de música.

---

## 3. Desglose Técnico de Módulos Implementados

### 3.1. Gestión Multiproyecto ([projectManager.ts](../src/config/projectManager.ts))
* Inicializa automáticamente `projects/proyecto-inicial/` la primera vez y migra archivos previos que existieran en las carpetas raíz (`input/`, `workspace/`, `output/`).
* Mantiene el proyecto activo en `projects/.active`, ordena proyectos por `updatedAt` descendente y protege contra eliminación del último proyecto existente.
* Persiste `tone` y `durationSeconds` en `project.json` al generar el Prompt Maestro o importar el bloque.

### 3.2. Prompt Maestro 6-en-1 y Config. Global ([formatConfig.ts](../src/services/formatConfig.ts), [scriptGenerator.ts](../src/services/scriptGenerator.ts))
* **Config. Global:** Permite editar y restaurar independientemente 7 módulos (`prompt_maestro`, `guion_limpio`, `elevenlabs`, `remotion`, `storyboard`, `flow_visual`, `musica`) con soporte de interpolación de variables (`{{topic}}`, `{{durationSeconds}}`, `{{targetWords}}`, `{{approxScenes}}`, `{{musicDurationSeconds}}`, `{{characterStatus}}`, `{{styleAnchor}}`, `{{customInstructions}}`).
* **Prompt Maestro selectivo:** Desde Paso 1 el usuario puede elegir qué módulos incluir (por defecto los 6), generando un único prompt con reglas de retención vertical (Hook 0–3s sin saludos, Tensión 3–10s, Micro-beats con *re-hook* si supera 45s, Clímax y cierre en *loop* o pregunta específica), coherencia cruzada entre módulos y prohibición de sub-bloques Markdown anidados dentro del bloque principal.
* **Importación única (`parseUnifiedScriptBundle`):**
  * Parsea en un solo pegado las 6 secciones (`=== GUION_LIMPIO ===`, `=== ELEVENLABS ===`, `=== REMOTION_JSON ===`, `=== FLOW_VISUAL ===`, `=== MUSICA_PROMPT ===`, `=== STORYBOARD_JSON ===`), tolerando encabezados ligeramente variados y cercos de código externos.
  * `sanitizeCleanScript()` limpia automáticamente residuos de markdown, etiquetas `[...]`, encabezados de sección (`Hook:`, `Cierre:`) y viñetas al importar `GUION_LIMPIO`.
  * `validateAndFormatStoryboard()` valida `start`/`end`/`image_prompt`/`camera_motion` y cierra huecos entre escenas (`scene[i].end = scene[i+1].start`).
  * El `styleAnchor` definido por el usuario en Config. Global se trata como **única variable maestra de estilo visual**: al importar `FLOW_VISUAL`, [server.ts](../src/server.ts#L431-L435) guarda `characterPrefix` en el proyecto pero no sobrescribe `styleAnchor` con ocurrencias del LLM.
  * Cuando el bloque completo está aplicado (`cleanScript`, `elevenlabsScript`, `remotionStyle` y `storyboard`), el Paso 1 se compacta en una tarjeta de **Resumen del Proyecto** con chips de aplicado/pendiente y botón para expandir o volver a mostrar el importador.

### 3.3. Transcripción, Alineación y Storyboard ([transcriber.ts](../src/services/transcriber.ts), [sceneDirector.ts](../src/services/sceneDirector.ts))
* **Decodificación y Whisper:** `decodeAudioToFloat32()` convierte cualquier audio (`.mp3`, `.wav`, `.m4a`) a PCM mono `16 kHz` mediante `ffmpeg-static` y lo procesa con `@huggingface/transformers` (`whisper-small` `q8`, chunks de 30s con *stride* de 5s) o con OpenAI Whisper si `TRANSCRIBER_PROVIDER=openai`.
* **Alineación ortográfica (`alignWhisperWithScript`):** Al subir el `voiceover.mp3` (o correr `transcribe`), ejecuta un algoritmo de programación dinámica **Needleman-Wunsch** comparando similitud normalizada y distancia de Levenshtein entre cada token de Whisper y el `script.txt` limpio. Conserva la ortografía, tildes, signos (`¿?`, `¡!`, cifras) del guion original usando los tiempos reales hablados de Whisper e interpolando palabras omitidas proporcionalmente.
* **Auto-sync de Storyboard (`syncStoryboardToDuration`):** Al subir la locución o transcribir, escala proporcionalmente los `start`/`end` de todas las escenas de `storyboard.json` para que coincidan con la duración real exacta del audio.
* **Vista previa sin locución (`generateEstimatedTimestampsFromScript`):** Si aún no hay `voiceover.mp3`, distribuye tiempos estimados por longitud y pausas de puntuación (`source: "estimated"`) para habilitar renders rápidos de revisión.
* **Editor de timestamps en UI:** La pestaña **Timestamps** en Paso 3 permite editar palabra por palabra, inicio y fin, y persistir con `PUT /api/timestamps`.

### 3.4. Generación de Escenas: Google Flow (Playwright) y API Gemini ([flowBatchGenerator.ts](../src/services/flowBatchGenerator.ts), [imageGenerator.ts](../src/services/imageGenerator.ts))
* **Sesión persistente:** `openFlowLoginSession()` abre Chromium con el perfil `.mega-flow-profile/` para iniciar sesión en Google una sola vez.
* **Cola pipelined en 1 pestaña / 1 proyecto (`generateFlowBatchScenes`):**
  * Crea o entra en un proyecto de Google Flow y selecciona relación vertical `9:16` y salida `x1` en el popover de ajustes (`Activador de ajustes`).
  * Si hay escenas con `use_character: true`, sube `assets/brand/character_ref.png` una sola vez y calcula su hash **SHA-256** para ignorar la imagen de referencia al recolectar resultados generados.
  * Envía prompts de manera concurrente manteniendo hasta `concurrency` (configurable 1–10 en UI, default 5) escenas *en vuelo* simultáneamente en la misma pestaña.
  * Antes de cada escena prepara el compositor: verifica texto del prompt, adjunta el chip del personaje desde la pestaña `Subidas/Uploads` del modal de ingredientes si `use_character === true` (o limpia chips de imagen si `false`), cierra overlays (`cdk-overlay`) y verifica `hasChip === needsCharacter && hasPrompt` antes de pulsar generar.
  * Etiqueta tarjetas recién creadas en el DOM y empareja imágenes descargadas por etiqueta DOM, palabras clave del prompt (`MATCH_STOP_WORDS`), fallback único o timeout (`95s`), con reintento automático tras `150s`.
  * Emite progreso en vivo (`flowProgress`: completadas/total/última escena) hacia la barra de progreso de Paso 3.
* **Edición y carga manual en Paso 3:** Cada tarjeta de escena permite copiar el prompt ensamblado (`characterPrefix + image_prompt + styleAnchor`), editar `image_prompt`, `camera_motion` y `use_character` (`PATCH /api/scenes/:sceneId`), regenerar una sola escena en Flow (`POST /api/scenes/:sceneId/generate-flow`), subir/reemplazar individualmente o subir en lote (`POST /api/scenes/upload-batch`) con conversión automática a PNG vía `ffmpeg-static`.
* **Fallback API Gemini (`imageGenerator.ts`):** Si `GEMINI_API_KEY` está configurada, el servidor usa `gemini-3-pro-image-preview` (multimodal con `character_ref.png`) y `gemini-2.5-flash-image` en paralelo con `p-limit(4)`.

### 3.5. Música Instrumental Local con ACE-Step 1.5 ([musicGenerator.ts](../src/services/musicGenerator.ts))
* **Control del ciclo de vida desde el panel:** `startAceStepService()` localiza la carpeta `ACE-Step-1.5` (por `ACESTEP_DIR`, raíz del repo o carpetas comunes del usuario), ejecuta `uv run acestep-api` en grupo de procesos desacoplado (`detached: true`), transmite stdout/stderr en tiempo real al registro de ejecución del Paso 2 y actualiza el chip del header (`Apagado` / `Iniciando...` / `Conectado`). `stopAceStepService()` envía `SIGTERM`/`SIGKILL` al grupo de procesos y espera a que el puerto `8001` deje de responder.
* **Generación con colchón de duración (`generateAceStepMusic`):**
  * Calcula la duración objetivo desde el `voiceover.mp3` (medida real con `ffmpeg-static`), el `durationSeconds` del proyecto o palabras del guion, y suma un **colchón de `+25 %` (mínimo `+12s`)** para evitar cortes abruptos o loops evidentes.
  * Envía tarea a `/release_task` (`lyrics: "[inst]"`, `audio_format: "wav"`, `inference_steps: 8`, `thinking: true`), hace polling a `/query_result` con timeout de 5 minutos, descarga el WAV y lo convierte a MP3 `192k` en `projects/<slug>/input/bg_music.mp3`.
  * También funciona con música subida manualmente al proyecto o respaldo global en `assets/brand/bg_music.mp3`.

### 3.6. Motor de Video Remotion ([MainComposition.tsx](../src/remotion/MainComposition.tsx), [AnimatedScene.tsx](../src/remotion/components/AnimatedScene.tsx), [DynamicCaptions.tsx](../src/remotion/components/DynamicCaptions.tsx), [presets.ts](../src/remotion/presets.ts), [videoRenderer.ts](../src/services/videoRenderer.ts))
* **Presets y validación (`presets.ts`):** 4 presets completos por tono (`curioso y dinámico`, `misterio y urgencia`, `educativo cercano`, `humorístico e irónico`) mezclados y saneados con límites seguros sobre `RemotionVisualConfig` (24 campos).
* **Animación de escenas y transiciones (`AnimatedScene.tsx`):**
  * 4 movimientos Ken Burns con `Easing.inOut` (`zoom_in`, `zoom_out`, `pan_left`, `pan_right`) modulados por `camera_intensity` (`0.5–1.6`).
  * 8 transiciones: `cut`, `fade`, `slide_up`, `zoom_punch`, `flash_white`, `blur_dissolve`, `wipe_left`, `glitch`, configurables globalmente o escena por escena (`scene_transitions`), con solapamiento real de `6 frames` en crossfades (`fade`, `blur_dissolve`).
  * `impact_scenes` (pulso breve de escala en momentos de giro/clímax) y `hook_shake` (sacudida amortiguada de cámara en la escena 1).
* **Capas cinematográficas y branding (`MainComposition.tsx`):**
  * 5 filtros `color_grade` (`neutral`, `cinematic_warm`, `dark_thriller`, `vibrant_pop`, `cyber_cool`).
  * `bottom_gradient` para legibilidad en el tercio inferior, `vignette`, `film_grain` SVG dinámico frame a frame, `progress_bar` superior, `watermark.png` en esquina superior derecha y `hook_badge` inicial (`pill`, `neon_box`, `alert_banner`) con fade-in/out de `2.6s`.
* **Subtítulos dinámicos (`DynamicCaptions.tsx`):**
  * `groupWordsSmart()` agrupa 1–4 palabras respetando signos de fin de oración, comas, longitud máxima (20 caracteres) y pausas mayores a `0.35s`.
  * 4 estilos visuales (`bold_outline`, `pill_dark`, `glow`, `kinetic_box`), 4 familias tipográficas (`sans_bold`, `impact`, `geometric`, `editorial_serif`), 4 animaciones (`pop_spring`, `slide_fade`, `karaoke_scale`, `snap`), tamaño (`44–82px`), grosor de contorno (`2–8px`), mayúsculas configurables, `captions_y` en Safe Zone y resaltado de `highlight_keywords`.
* **Mezcla de audio:** locución al `100 %` + música de fondo en `loop` con *ducking* automático cuando el narrador habla (`isSpeakingAtFrame` con ventana `-0.12s` a `+0.16s`) y *fade-out* de `1.5s` al final.
* **Renderizado seguro (`videoRenderer.ts`):** copia assets a un directorio temporal (`stagingDir`), inyecta `extensionAlias` `.js → .ts/.tsx` en Webpack, renderiza en **Vista Previa rápida** (`540×960`, CRF `28` cuando no hay voiceover) o **Final HD** (`1080×1920`, CRF `18`), y escribe de forma atómica (`.rendering.mp4` → `final_video.mp4`) para evitar videos corruptos y forzar la recarga del reproductor.

---

## 4. Cronología de lo que Hemos Estado Haciendo (54 commits)

El historial completo en `main` abarca 4 días intensivos de desarrollo del 15 al 18 de noviembre de 2026:

1. **Fase 1 — Fundación del Panel Web, Paquete 3-en-1 y Música Local (15 nov, 10 commits: `631e5f2` → `54a0230`)**
   * Creación del panel web multiproyecto, soporte de duración hasta 90s y flujo de pegado único **3-en-1** (`GUION_LIMPIO` + `ELEVENLABS` + `REMOTION_JSON`) con caja de copia rápida para ElevenLabs.
   * Desarrollo en rama `feat/ace-step-music` (mergeada en `54a0230`): generador de prompts musicales contextuales y cliente completo de **ACE-Step 1.5** con timeout de 5 min, descarga WAV + conversión a MP3 con `ffmpeg-static`, música por proyecto con fallback de marca y fade-out en Remotion.

2. **Fase 2 — Salto a Google Flow sin API Gemini (15 nov, 7 commits: `4b117a5` → `a58c48d`)**
   * Evolución del bloque a **4-en-1** incorporando `STORYBOARD_JSON`, adaptación del Paso 2 para funcionar sin `GEMINI_API_KEY` y creación de la primera versión paralela de [flowBatchGenerator.ts](../src/services/flowBatchGenerator.ts) con Playwright.
   * Corrección crítica en Webpack de Remotion (`extensionAlias` `.js → .ts/.tsx`, `a58c48d`) para compatibilidad con ESM `NodeNext`.

3. **Fase 3 — Endurecimiento de Google Flow y Salto de Calidad del Pipeline (16 nov, 18 commits: `c079aaf` → `4492145`)**
   * **Estabilización exhaustiva de Playwright (15 commits):** selectores exactos de `Activador de ajustes` y `Añadir ingredientes`, selección de `9:16` y `x1`, manejo de overlays Angular (`cdk-overlay`), filtrado de `character_ref.png` por **SHA-256**, cambio de arquitectura a **1 pestaña / 1 proyecto con cola pipelined** (`490ebb7`) y subida única del personaje, manejo de la pestaña `Subidas/Uploads` en el modal, verificación estricta de chip adjunto y texto antes de generar, y matching preciso por etiquetas DOM + palabras clave (`4492145`).
   * **Salto de calidad audiovisual (`fc0de88`, `7eef81a`, `8dc5fc2`):** alineación Whisper↔Guion limpio, agrupación inteligente de subtítulos, crossfades reales, audio ducking, render en vista previa `540×960`, timestamps estándar estimados sin audio, auto-sync al subir voiceover, editor inline de escenas y timestamps, progreso en vivo de Flow y reemplazo atómico de `final_video.mp4`.

4. **Fase 4 — Control Integrado de ACE-Step y Rediseño Modular (16 nov, 5 commits: `9395a12` → `f8f1ada`)**
   * Botón **Iniciar / Detener ACE-Step** desde el panel con chip de estado en el header, transmisión de logs a Paso 2 y espera real de cierre de proceso y puerto (`5a85100`).
   * Rediseño visual con barra lateral (**Mega Studio** / **Config. Global**), sistema modular de formatos (`formatConfig.ts`) y tarjeta de resumen compacto en Paso 1 (`f8f1ada`).

5. **Fase 5 — Prompt Maestro 6-en-1 y Config. Global Unificada (17–18 nov, 5 commits: `a11926d` → `7fad78c`)**
   * Selector granular de módulos en el Prompt Maestro (`a11926d`) y consolidación del bloque **6-en-1** (`a2a199a`) añadiendo `FLOW_VISUAL` y `MUSICA_PROMPT`, más colchón musical y sincronización automática del storyboard con la duración de locución.
   * Unificación de toda la edición de reglas/esquemas en **Config. Global**, eliminando la UI redundante de Project Config (`5172b00`), y habilitación de generación musical con ACE-Step antes de subir el voiceover (`7fad78c`).

6. **Fase 6 — Motor Visual Remotion Avanzado y Reglas de Coherencia (18 nov, 6 commits: `258ed91` → `d4e8cdc`)**
   * Gran expansión de controles visuales en Remotion (`258ed91`): 8 transiciones, 4 fuentes, 4 animaciones de subtítulos, `color_grade`, `film_grain`, `bottom_gradient`, `progress_bar`, estilos de `hook_badge` y `impact_scenes`, más dos fixes inmediatos de React hooks (`032ff12`) y `Easing.sin` (`0f02fd5`).
   * Refinamiento de reglas y sanitización automática de `GUION_LIMPIO` (`470ed5f`), reglas de coherencia cruzada entre los 6 módulos + re-hook/loop + anti sub-bloques anidados (`37a8aed`), y bloqueo del `styleAnchor` definido por el usuario como única variable visual + reglas de narrativa/personajes secundarios del mismo universo (`d4e8cdc`, `HEAD` actual).

---

## 5. Cosas Pendientes, Brechas y Deuda Técnica

### Bloque A — Pendientes Críticos del Roadmap Original

> [!IMPORTANT]
> La producción completa hasta el archivo `final_video.mp4` ya funciona, pero **todo el Paso 5 (subida a la nube y publicación automática en redes sociales)** está pendiente de implementar.

1. **Módulo 5a: Almacenamiento en la Nube (`storageUploader.ts`)**
   * **Qué falta:** implementar la subida de `projects/<slug>/output/final_video.mp4` a **Cloudflare R2** o AWS S3 (requerido especialmente por la API de Meta para Instagram/Facebook Reels) y generar una URL pública temporal.
   * **Estado actual:** ni `src/services/storageUploader.ts` ni la dependencia `@aws-sdk/client-s3` existen aún; solo están declaradas las variables `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME` y `R2_PUBLIC_DOMAIN` en [.env.example](../.env.example#L19-L24).

2. **Módulo 5b: Publicación Multiplataforma (`socialPublisher.ts`) + UI en Paso 3**
   * **Qué falta:** integrar **Postiz** o **Upload-Post** para publicar automáticamente en **YouTube Shorts, TikTok, Instagram Reels y Facebook Reels** usando `title` y `caption` generados en `storyboard.json`, más una pestaña/panel de publicación en el Paso 3 del frontend (estado por plataforma, programación opcional y edición final de título/hashtags).
   * **Estado actual:** solo están reservadas las variables `PUBLISHER_API_URL`, `PUBLISHER_API_KEY`, `YT_CHANNEL_ID`, `TIKTOK_ACCOUNT_ID`, `IG_ACCOUNT_ID` y `FB_PAGE_ID` en [.env.example](../.env.example#L26-L32).

3. **Assets iniciales de marca y guía de onboarding**
   * **Qué falta:** la carpeta `assets/brand/` en el repositorio solo contiene `.gitkeep`. Falta documentar o proveer plantillas/guía inicial para `character_ref.png`, `watermark.png` y `bg_music.mp3` por defecto para nuevos clones.

### Bloque B — Mejoras Funcionales Importantes

> [!WARNING]
> El mayor riesgo de calidad visual actual está en la carga de tipografías en Remotion y en la fragilidad inherente de automatizar el DOM de Google Flow.

4. **Carga garantizada de fuentes en Remotion**
   * [DynamicCaptions.tsx](../src/remotion/components/DynamicCaptions.tsx#L30-L35) y [MainComposition.tsx](../src/remotion/MainComposition.tsx#L52) declaran `'Plus Jakarta Sans'`, `'Anton'`, `'Montserrat'` y `'Playfair Display'`, pero **no cargan las fuentes** mediante `@remotion/google-fonts` ni `@font-face` locales. En Linux o máquinas sin esas fuentes instaladas, Chromium hará fallback a fuentes del sistema (`Liberation Sans`/`DejaVu Sans`), perdiendo la diferenciación entre estilos (`impact`, `geometric`, `editorial_serif`).

5. **Desfase entre el CLI ([index.ts](../src/index.ts)) y el Panel Web ([server.ts](../src/server.ts))**
   * En [index.ts](../src/index.ts#L24-L38), el CLI no pasa `paths.script` a `transcribeVoiceover()` (por lo que no alinea ortografía con `script.txt`), no ejecuta `syncStoryboardToDuration()`, no genera timestamps estimados para vista previa sin audio, ni expone pasos para Google Flow o ACE-Step 1.5.

6. **Cancelación de trabajos en ejecución y modularización de Google Flow**
   * El panel web no tiene botón ni endpoint para cancelar un lote de Google Flow o un renderizado largo en curso.
   * [flowBatchGenerator.ts](../src/services/flowBatchGenerator.ts) concentra 1,239 líneas altamente acopladas al DOM actual de `labs.google/fx/tools/flow` (Angular overlays, textos de botones en español/inglés) y requiere modo gráfico (`headless: false`). Necesita modularización, manejo explícito de cancelación y mejores diagnósticos ante cambios de UI de Google.

7. **Automatización opcional de Locución (ElevenLabs API)**
   * Actualmente el paso de voz es 100 % manual (copiar `=== ELEVENLABS ===`, generar en la web de ElevenLabs y arrastrar el `.mp3`). Aunque es ideal para evitar costos de API, añadir soporte opcional vía `ELEVENLABS_API_KEY` permitiría un modo completamente desatendido de principio a fin.

### Bloque C — Bugs Menores, Limpieza y Deuda Técnica

8. **Modelo Gemini inválido/no estándar en [styleConfig.ts](../src/config/styleConfig.ts#L36)**
   * `MODELS.sceneDirector` tiene como valor por defecto `"gemini-3.8-flash"`, el cual probablemente falle si alguien activa `GEMINI_API_KEY` sin sobreescribir `GEMINI_TEXT_MODEL` (en la spec figuraba `gemini-2.5-flash`).

9. **Dependencia implícita `@remotion/bundler`**
   * [videoRenderer.ts](../src/services/videoRenderer.ts#L5) importa `@remotion/bundler`, pero no aparece listado explícitamente en `dependencies` de [package.json](../package.json) (depende de resolución transitiva de `@remotion/renderer`). Conviene declararlo en la misma versión `^4.0.543`.

10. **Textos legacy y typos en UI y Backend**
    * [index.html](../public/index.html#L673-L674): línea duplicada `"actualizará automáticamente."` en la descripción de **Config. Global**.
    * [index.html](../public/index.html#L643): texto antiguo `"4. Renderizar Video"` cuando el botón en Paso 2 pasó a llamarse `"Renderizar Video"` (sin numeración fija).
    * Mensajes en [server.ts](../src/server.ts#L582) (líneas `582`, `590`, `888`, `901`, `1035`), [flowBatchGenerator.ts](../src/services/flowBatchGenerator.ts#L947) y [app.js](../public/app.js#L571) que siguen mencionando `"bloque 3 en 1"` o `"bloque 4 en 1"` en vez de `"6 en 1"`.
    * En [app.js](../public/app.js#L819-L821), `saveUnifiedBundle()` muestra un mensaje fijo de 3 módulos aunque haya importado los 6, y al recargar el textarea del importador ([app.js](../public/app.js#L406-L423)) no reconstruye las secciones `=== FLOW_VISUAL ===` ni `=== MUSICA_PROMPT ===`.
    * Restos sin uso en `public/app.js`: listeners/selectores para `#btn-music-prompt` ([L1031](../public/app.js#L1031)) y `#gen-tone` ([L369](../public/app.js#L369), [L1042](../public/app.js#L1042)), que ya fueron retirados del HTML.

11. **Endpoints en [server.ts](../src/server.ts) sin interfaz conectada**
    * Tras unificar la configuración en `Config. Global` (`5172b00`), quedaron sin consumidor en el frontend los endpoints `/api/config/project/:moduleKey`, `/api/config/project/reset`, `/api/project/section/:sectionKey`, `/api/script/remotion-style`, `/api/script/elevenlabs` y `/api/projects/tone` (además `/api/music/prompt` sigue en `app.js` ligado al botón retirado `#btn-music-prompt`). Conviene decidir si se reutilizan (por ejemplo para exponer un editor directo de `remotion_style.json` en el panel) o se deprecian.

12. **Falta de documentación, suite de tests y scripts auxiliares**
    * No existe `README.md` en la raíz del proyecto.
    * No hay pruebas unitarias (críticas para funciones puras como `parseUnifiedScriptBundle`, `sanitizeCleanScript`, `alignWhisperWithScript`, `mergeVisualConfig` y `groupWordsSmart`) ni flujo de CI (`typecheck` + `test`).
    * Falta un script npm dedicado para `remotion studio` en [package.json](../package.json), y definir en [.gitignore](../.gitignore) si `config/global_formats.json` debe versionarse o ignorarse.

---

## 6. Cómo Operar el Proyecto Hoy (Guía Rápida)

### Comandos Disponibles
* `npm install` (y `npx playwright install chromium` si se usa automatización de Google Flow en un entorno nuevo).
* `npm run panel`: levanta **Mega Studio** en `http://localhost:3000` (configurable con `PANEL_PORT`).
* `npm run dev [transcribe|direct|images|render|all]`: ejecuta el pipeline CLI sobre el proyecto activo.
* `npm run typecheck`: valida tipos TypeScript (`tsc --noEmit`).

### Configuración (`.env`)
* **Modo recomendado (Local-First / Sin APIs obligatorias):** funciona sin claves externas usando Prompt Maestro copy-paste, Whisper local (`@huggingface/transformers`), Google Flow vía Playwright y ACE-Step 1.5 local (`uv run acestep-api` en `./ACE-Step-1.5` o `ACESTEP_DIR`).
* **Modo API opcional:** configurar `GEMINI_API_KEY` (y opcionalmente `GEMINI_TEXT_MODEL`, `GEMINI_CHARACTER_IMAGE_MODEL`, `GEMINI_CONCEPT_IMAGE_MODEL`) y/o `TRANSCRIBER_PROVIDER=openai` + `OPENAI_API_KEY`.

### Flujo Diario en Mega Studio
1. **Crear o elegir proyecto** en la barra superior (`+ Nuevo Video`) y ajustar plantillas globales si hace falta en **Config. Global**.
2. **Paso 1 — Prompt Maestro e Importación:** llenar tema, duración, presencia de personaje y notas; pulsar **Generar Prompt**, ejecutarlo en tu LLM externo y pegar toda la respuesta en **Bloque Maestro (6 en 1)** -> **Aplicar y guardar todo**.
3. **Paso 1 — Assets:** subir `character_ref.png` (si aplica personaje) y opcionalmente `watermark.png`.
4. **Paso 3 — Escenas:** pulsar **Abrir Flow (Login)** la primera vez, luego **Generar lote en Flow** (o subir imágenes manualmente); ajustar prompts/movimientos o regenerar escenas individuales si hace falta.
5. **Paso 1/2 — Audio y Música:** copiar la caja de ElevenLabs, generar el audio en ElevenLabs y subir `voiceover.mp3` (auto-transcribe con Whisper local y sincroniza el storyboard). Iniciar **ACE-Step** en Paso 2 y generar la música instrumental en Paso 1.
6. **Paso 2 y 3 — Render y Revisión:** pulsar **Renderizar Video** (vista previa rápida si aún no hay voiceover, o `1080×1920` HD final si ya está el audio) y revisar/descargar en la pestaña **Video Final**.

---

## 7. Hoja de Ruta Sugerida

### Sprint 1 — Pulido y *Quick Wins* (Estabilidad Inmediata)
* Corregir textos legacy (`3 en 1` / `4 en 1` → `6 en 1`), el typo duplicado en [index.html](../public/index.html#L673-L674) y limpiar selectores muertos en [app.js](../public/app.js).
* Revisar y corregir `MODELS.sceneDirector` en [styleConfig.ts](../src/config/styleConfig.ts#L36) y declarar `@remotion/bundler` explícitamente en [package.json](../package.json).
* Integrar `@remotion/google-fonts` (o fuentes locales `@font-face`) para que `Plus Jakarta Sans`, `Anton`, `Montserrat` y `Playfair Display` se rendericen de forma idéntica en cualquier sistema operativo.
* Crear `README.md` y añadir tests unitarios base (usando `node:test` nativo de Node 22) para `parseUnifiedScriptBundle`, `alignWhisperWithScript`, `mergeVisualConfig` y `groupWordsSmart`.

### Sprint 2 — Experiencia de Estudio y Paridad CLI
* Añadir botón/endpoint **Cancelar ejecución** (`AbortController` / cierre limpio de Playwright y render).
* Exponer en la UI del proyecto un editor visual/JSON para `remotion_style.json` (aprovechando `/api/script/remotion-style`) y permitir re-ver `FLOW_VISUAL`/`MUSICA_PROMPT` al reabrir el importador 6-en-1.
* Actualizar [index.ts](../src/index.ts) para lograr paridad con el servidor (alineación Whisper↔guion, `syncStoryboardToDuration`, vista previa sin audio y bandera para Flow/ACE-Step).
* Refactorizar [flowBatchGenerator.ts](../src/services/flowBatchGenerator.ts) en módulos pequeños (sesión, selectores/compositor, matcher de resultados) y añadir soporte opcional de ElevenLabs API.

### Sprint 3 — Cierre del Pipeline (Paso 5: Distribución Automática)
* Instalar `@aws-sdk/client-s3` e implementar `src/services/storageUploader.ts` para subir `final_video.mp4` a **Cloudflare R2** (con política de limpieza/TTL).
* Implementar `src/services/socialPublisher.ts` integrado con **Postiz** o **Upload-Post** para **YouTube Shorts, TikTok, Instagram Reels y Facebook Reels**.
* Añadir una pestaña **Publicar** en el Paso 3 de Mega Studio con previsualización de `title` y `caption` editables, checkboxes de plataformas y estado de publicación.
