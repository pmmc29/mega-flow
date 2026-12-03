# Especificación de Arquitectura: Pipeline Automatizado "Mega Explains"

## 1. Objetivo del Proyecto
Construir una aplicación CLI / Pipeline automatizado en **Node.js + TypeScript** que reciba un archivo de audio (locución) y un guion en texto, genere escenas ilustradas en formato vertical (`9:16`) manteniendo la consistencia de un personaje recurrente cuando sea necesario, renderice un video dinámico con subtítulos sincronizados y lo publique automáticamente en **YouTube Shorts, TikTok, Instagram Reels y Facebook Reels**.

---

## 2. Stack Tecnológico
* **Runtime & Lenguaje:** Node.js (v20+) con TypeScript (`tsx` para ejecución directa).
* **Transcripción y Alineación (Word-Level Timestamps):** OpenAI Whisper API (`whisper-1` con `timestamp_granularities: ["word"]`) o Deepgram SDK.
* **Orquestación & Director de Escenas:** SDK oficial `@google/genai` usando `gemini-2.5-flash` con *Structured Outputs* (JSON Schema).
* **Generación de Imágenes:** SDK oficial `@google/genai`:
  * **Escenas con personaje:** `gemini-3-pro-image-preview` (Nano Banana Pro) enviando imagen de referencia multimodal.
  * **Escenas conceptuales (sin personaje):** `gemini-2.5-flash-image` (Nano Banana 2.1).
* **Motor de Video y Renderizado:** **Remotion** (`@remotion/cli`, `@remotion/renderer`, React) en resolución `1080x1920` a `30 FPS`.
* **Almacenamiento Temporal (para Meta Graph API):** Cloudflare R2 o AWS S3 (`@aws-sdk/client-s3`).
* **Publicación Multiplataforma:** Integración vía API REST con **Postiz** (self-hosted/cloud) o **Upload-Post** para distribuir a YouTube, TikTok, Instagram y Facebook desde un único endpoint.

---

## 3. Estructura de Directorios del Proyecto

```text
mega-explains-pipeline/
├── assets/
│   ├── brand/
│   │   ├── character_ref.png       # Hoja de personaje maestra (fondo neutro, alta res)
│   │   ├── watermark.png           # Logo/marca de agua "Mega Explains"
│   │   └── bg_music.mp3            # Música de fondo libre de copyright
├── input/
│   ├── script.txt                  # Guion original del episodio
│   └── voiceover.mp3               # Audio grabado/generado de la locución
├── workspace/                      # Archivos temporales generados por ejecución
│   ├── timestamps.json             # Salida de alineación palabra por palabra
│   ├── storyboard.json             # Escenas estructuradas generadas por Gemini
│   └── scenes/                     # Imágenes 9:16 descargadas (scene_001.png, etc.)
├── output/
│   └── final_video.mp4             # Video vertical final renderizado (1080x1920)
├── src/
│   ├── config/
│   │   └── styleConfig.ts          # Constantes de estilo visual (Style Anchor), safe zones y prompts base
│   ├── services/
│   │   ├── transcriber.ts          # Paso 1: Audio -> timestamps.json
│   │   ├── sceneDirector.ts        # Paso 2: Guion + Timestamps -> storyboard.json
│   │   ├── imageGenerator.ts       # Paso 3: Generación paralela con Nano Banana Pro / 2.1
│   │   ├── storageUploader.ts      # Paso 5a: Subida de final_video.mp4 a R2/S3 (URL pública)
│   │   └── socialPublisher.ts      # Paso 5b: Publicación en YT, TikTok, IG y FB
│   ├── remotion/
│   │   ├── index.ts                # Entry point de Remotion
│   │   ├── Root.tsx                # Registro de composición MegaExplainsShort (1080x1920)
│   │   ├── MainComposition.tsx     # Ensamblaje de escenas, Ken Burns, audio ducking y subtítulos
│   │   └── components/
│   │       ├── AnimatedScene.tsx   # Efectos de cámara (zoom_in, zoom_out, pan_left, pan_right)
│   │       └── DynamicCaptions.tsx # Subtítulos sincronizados por palabra en zona segura
│   └── index.ts                    # Orquestador principal CLI (ejecuta pasos 1 al 5)
├── .env                            # API Keys (GEMINI_API_KEY, OPENAI_API_KEY, R2_*, POSTIZ_*)
├── package.json
└── tsconfig.json
```

---

## 4. Flujo de Datos y Especificación por Módulo

### Módulo 1: `transcriber.ts` (Audio -> Word Timestamps)
* **Input:** `input/voiceover.mp3`
* **Proceso:** Envía el audio a la API de transcripción solicitando marcas de tiempo a nivel de palabra (`word`).
* **Output (`workspace/timestamps.json`):**
```json
{
  "duration": 42.5,
  "words": [
    { "word": "¿Alguna", "start": 0.0, "end": 0.35 },
    { "word": "vez", "start": 0.35, "end": 0.55 }
  ]
}
```

### Módulo 2: `sceneDirector.ts` (Director de Escenas con Gemini)
* **Input:** `input/script.txt` + `workspace/timestamps.json`
* **Proceso:** Llama a `gemini-2.5-flash` con `responseMimeType: "application/json"` y un `responseSchema` estricto.
* **Reglas del Prompt del Sistema:**
  * Dividir la narración en bloques visuales de **3.0 a 5.0 segundos** máximo (ritmo dinámico para retención vertical).
  * El `end` de una escena debe coincidir exactamente con el `start` de la siguiente para evitar pantallas negras.
  * Determinar `use_character: boolean`: marcar `true` cuando la escena requiera reacción emocional, presentación o interacción del anfitrión; marcar `false` para diagramas, objetos, escenarios o conceptos abstractos.
  * Generar `image_prompt` en **inglés**, descriptivo, sin incluir texto dentro de la imagen (a menos que sea una etiqueta mínima) y dejando aire en el tercio inferior para los subtítulos.
  * Asignar un `camera_motion` de la lista: `"zoom_in" | "zoom_out" | "pan_left" | "pan_right"`.
* **Output (`workspace/storyboard.json`):**
```json
{
  "title": "Título atractivo para redes",
  "caption": "Descripción corta + #MegaExplains #Curiosidades",
  "scenes": [
    {
      "id": 1,
      "start": 0.0,
      "end": 3.8,
      "use_character": true,
      "image_prompt": "Medium shot of the host character looking shocked while pointing at a glowing holographic brain...",
      "camera_motion": "zoom_in"
    }
  ]
}
```

### Módulo 3: `imageGenerator.ts` (Nano Banana Pro & 2.1)
* **Input:** `workspace/storyboard.json` + `assets/brand/character_ref.png` + `STYLE_ANCHOR` (definido en `styleConfig.ts`).
* **Proceso:** Ejecuta las peticiones en lotes concurrentes (ej. `p-limit` con concurrencia de 3 a 5 peticiones simultáneas) usando `@google/genai`:
  * **Rama A (`use_character === true`):**
    * Modelo: `gemini-3-pro-image-preview` (Nano Banana Pro).
    * Payload `contents`: `[characterRefImagePart, { text: "Maintain exact character design, facial features, and outfit from the reference image. " + scene.image_prompt + ", " + STYLE_ANCHOR }]`.
    * Config: `aspectRatio: "9:16"`.
  * **Rama B (`use_character === false`):**
    * Modelo: `gemini-2.5-flash-image` (Nano Banana 2.1).
    * Payload `contents`: `[{ text: scene.image_prompt + ", " + STYLE_ANCHOR }]`.
    * Config: `aspectRatio: "9:16"`.
* **Output:** Guarda cada imagen decodificada en `workspace/scenes/scene_001.png`, `scene_002.png`, etc.

### Módulo 4: `remotion/` (Composición y Renderizado Vertical)
* **Input:** `storyboard.json`, `timestamps.json`, `workspace/scenes/*.png`, `input/voiceover.mp3`, `assets/brand/bg_music.mp3`.
* **Especificaciones de Diseño (`1080x1920`, 30 FPS):**
  * **`AnimatedScene.tsx`:** Aplica interpolación lineal suave (`interpolate`) durante los frames de cada escena para escalar (`1.0` a `1.12`) o desplazar en ejes X/Y (`±40px`) según `camera_motion`, evitando imágenes estáticas.
  * **`DynamicCaptions.tsx`:** Agrupa palabras de `timestamps.json` en bloques de 2 a 3 palabras. Renderiza texto centrado verticalmente alrededor de `Y: 1350px` (dentro de la *Safe Zone* para no chocar con la UI de TikTok/Reels/Shorts), con fuente gruesa, contorno negro y resaltado de color en la palabra activa.
  * **Audio:** Pista de voz al `100%` de volumen + música de fondo al `12%`.
* **Ejecución:** Invocado desde Node mediante `@remotion/renderer` (`renderMedia()`) exportando `output/final_video.mp4` (codec `h264`).

### Módulo 5: `storageUploader.ts` & `socialPublisher.ts` (Distribución)
1. Sube `output/final_video.mp4` a Cloudflare R2 y obtiene una URL pública temporal.
2. Envía una petición `POST` a la API de **Postiz** (o Upload-Post) con:
   * `video_url`: URL pública del `.mp4`.
   * `title` y `description` generados en `storyboard.json`.
   * `platforms`: `["youtube", "tiktok", "instagram", "facebook"]`.

---

## 5. Variables de Entorno Requeridas (`.env`)
```env
GEMINI_API_KEY=
OPENAI_API_KEY=

# Cloudflare R2 (necesario para URL pública en Meta API)
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET_NAME=
R2_PUBLIC_DOMAIN=

# Publicación Multiplataforma
PUBLISHER_API_URL=
PUBLISHER_API_KEY=
YT_CHANNEL_ID=
TIKTOK_ACCOUNT_ID=
IG_ACCOUNT_ID=
FB_PAGE_ID=
```

---

## 6. Orden de Implementación Sugerido
1. Inicializar proyecto Node/TypeScript e instalar dependencias (`@google/genai`, `openai`, `remotion`, `@remotion/cli`, `@remotion/renderer`, `@aws-sdk/client-s3`, `dotenv`, `p-limit`).
2. Implementar y probar de forma aislada `transcriber.ts` y `sceneDirector.ts` usando un audio y guion de prueba de 30 segundos.
3. Implementar `imageGenerator.ts` verificando la carga en Base64 de `assets/brand/character_ref.png` y la respuesta multimodal de Nano Banana Pro / 2.1.
4. Crear la plantilla visual en `src/remotion/` y previsualizarla con `npx remotion studio` hasta ajustar tipografía, márgenes seguros y velocidad de movimiento de cámara.
5. Conectar el renderizado programático (`renderMedia`) y el módulo de subida (`storageUploader.ts` + `socialPublisher.ts`) en `src/index.ts`.

---

## 7. Prompt de Arranque para Antigravity
> *"Lee la arquitectura definida en `ARCHITECTURE.md`. Inicializa el proyecto desde cero con TypeScript y todas las dependencias necesarias. Empieza creando la estructura de carpetas, `styleConfig.ts`, y los módulos `transcriber.ts`, `sceneDirector.ts` e `imageGenerator.ts` usando el SDK `@google/genai`."*