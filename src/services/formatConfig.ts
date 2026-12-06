import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { CHARACTER_CONSISTENCY_PREFIX, PATHS, STYLE_ANCHOR } from "../config/styleConfig.js";

export type FormatModuleKey =
  | "prompt_maestro"
  | "guion_limpio"
  | "elevenlabs"
  | "remotion"
  | "storyboard"
  | "flow_visual"
  | "musica";

export type PromptIncludedModule =
  | "guion_limpio"
  | "elevenlabs"
  | "remotion"
  | "flow_visual"
  | "musica"
  | "storyboard";

export interface PromptMaestroFormat {
  includedModules: PromptIncludedModule[];
  roleIntro: string;
  retentionStructure: string;
  outputRules: string;
}

export interface GuionLimpioFormat {
  placeholderHint: string;
  rules: string;
}

export interface ElevenLabsFormat {
  placeholderHint: string;
  tagGuide: string;
}

export interface RemotionFormat {
  schemaExample: string;
  notes: string;
}

export interface StoryboardFormat {
  schemaExample: string;
  notes: string;
}

export interface FlowVisualFormat {
  schemaExample: string;
  promptRules: string;
  styleAnchor: string;
  characterPrefix: string;
}

export interface MusicaFormat {
  placeholderHint: string;
  promptRules: string;
  template: string;
  moods: Record<string, string>;
}

export interface ModularFormats {
  prompt_maestro: PromptMaestroFormat;
  guion_limpio: GuionLimpioFormat;
  elevenlabs: ElevenLabsFormat;
  remotion: RemotionFormat;
  storyboard: StoryboardFormat;
  flow_visual: FlowVisualFormat;
  musica: MusicaFormat;
}

export type PartialModularFormats = {
  [K in FormatModuleKey]?: Partial<ModularFormats[K]>;
};

export const FORMAT_MODULE_META: Array<{
  key: FormatModuleKey;
  label: string;
  description: string;
  variables: string[];
  hasProjectData: boolean;
}> = [
  {
    key: "prompt_maestro",
    label: "Prompt Maestro (Base)",
    description:
      "Rol, estructura de retención y reglas de salida. Ensambla automáticamente todos los módulos seleccionados a la medida del tema.",
    variables: [
      "{{topic}}",
      "{{durationSeconds}}",
      "{{targetWords}}",
      "{{approxScenes}}",
      "{{characterStatus}}",
      "{{customInstructions}}",
    ],
    hasProjectData: false,
  },
  {
    key: "guion_limpio",
    label: "1. Guion Limpio",
    description: "Formato y reglas del texto hablado limpio (=== GUION_LIMPIO ===).",
    variables: ["{{durationSeconds}}", "{{targetWords}}"],
    hasProjectData: true,
  },
  {
    key: "elevenlabs",
    label: "2. ElevenLabs (v3 / v4)",
    description: "Reglas y etiquetas emocionales/entonación (=== ELEVENLABS ===) para generar el voiceover.",
    variables: ["{{topic}}"],
    hasProjectData: true,
  },
  {
    key: "remotion",
    label: "3. Remotion JSON",
    description: "Esquema visual y reglas de estilo para Remotion (=== REMOTION_JSON ===).",
    variables: ["{{durationSeconds}}"],
    hasProjectData: true,
  },
  {
    key: "flow_visual",
    label: "4. Estilo Visual (Google Flow)",
    description:
      "Instrucciones para que el Prompt Maestro genere styleAnchor y characterPrefix a medida, y valores actuales aplicados.",
    variables: ["{{topic}}", "{{characterStatus}}"],
    hasProjectData: true,
  },
  {
    key: "musica",
    label: "5. Música de Fondo (ACE-Step)",
    description:
      "Instrucciones para que el Prompt Maestro genere el prompt instrumental (>= duración + colchón) y prompt actual.",
    variables: ["{{topic}}", "{{musicDurationSeconds}}"],
    hasProjectData: true,
  },
  {
    key: "storyboard",
    label: "6. Storyboard JSON",
    description: "Esquema de escenas, tiempos aproximados por palabras y prompts visuales (=== STORYBOARD_JSON ===).",
    variables: ["{{approxScenes}}", "{{durationSeconds}}", "{{characterStatus}}"],
    hasProjectData: true,
  },
];

export const DEFAULT_GLOBAL_FORMATS: ModularFormats = {
  prompt_maestro: {
    includedModules: ["guion_limpio", "elevenlabs", "remotion", "flow_visual", "musica", "storyboard"],
    roleIntro: [
      "Actúa como director creativo, guionista y editor audiovisual de video vertical corto (YouTube Shorts, Instagram Reels, TikTok).",
      "Diseña una pieza original y 100% coherente entre guion, interpretación vocal, edición en Remotion, dirección visual, música y storyboard.",
      "",
      "Datos del proyecto:",
      "- Tema / Idea: {{topic}}",
      "- Formato: Video vertical corto (Shorts / Reels / TikTok). Tú decides libremente la duración total, el número de escenas y el ritmo ideal para este tema.",
      "- Personaje anfitrión: {{characterStatus}}",
      "{{toneLine}}",
      "{{customInstructions}}",
    ].join("\n"),
    retentionStructure: [
      "Libertad creativa absoluta:",
      "- Elige la estructura narrativa, el tono, la duración, el ritmo de cortes, la voz y el cierre que mejor sirvan a este tema. Evita saludos genéricos o fórmulas repetitivas.",
      "",
      "Coherencia obligatoria entre módulos (todos deben trabajar juntos):",
      "- La paleta/atmósfera de REMOTION_JSON (accent_color, color_grade, caption_style) debe combinar con la dirección de arte de FLOW_VISUAL y el mood de MUSICA_PROMPT.",
      '- En REMOTION_JSON: "highlight_keywords" debe usar palabras literales de GUION_LIMPIO; "scene_transitions" debe tener exactamente la misma cantidad de elementos que "scenes" en STORYBOARD_JSON; e "impact_scenes" debe señalar los IDs exactos de los momentos clave.',
    ].join("\n"),
    outputRules: [
      "Formato de respuesta OBLIGATORIO (a prueba de errores de copiado):",
      "- Devuelve TODA tu respuesta dentro de UN ÚNICO bloque de código (```text ... ```) para copiarlo con un solo clic.",
      "- PROHIBIDO escribir texto, saludos o explicaciones fuera de ese bloque.",
      "- PROHIBIDO abrir sub-bloques (```json, ```txt) DENTRO del bloque principal; escribe los JSON en texto plano directamente debajo de su separador.",
      "- Respeta exactamente los nombres de los separadores solicitados y en este orden exacto:",
    ].join("\n"),
  },
  guion_limpio: {
    placeholderHint:
      "(Texto hablado limpio en español, sin títulos de bloques, sin markdown, sin emojis ni etiquetas entre corchetes; listo para leer en voz alta)",
    rules: [
      "Reglas para === GUION_LIMPIO === (guion maestro de locución y base exacta para subtítulos):",
      "- Adapta libremente la voz narrativa, el registro y la cadencia de las frases al tema, sonando siempre natural y humano al leerse en voz alta. Evita saludos genéricos o relleno inicial.",
      '- Limpieza estricta para TTS y subtítulos: prohibido usar títulos de secciones ("Hook:", "Desarrollo:", "Cierre:"), listas, negritas (**texto**), emojis, acotaciones entre paréntesis "(pausa)" o etiquetas "[...]".',
      '- Permite cifras y símbolos visuales claros ("85%", "$100", "1999"). Evita abreviaturas ambiguas o símbolos que el TTS lee mal ("EE.UU.", "aprox.", "etc.", "km/h", "&", "/", "~"); escríbelos completos.',
      "- Usa puntos, comas y signos de apertura/cierre (¿? ¡!) con intención clara para marcar respiraciones de voz y cortes de subtítulos.",
      "- Si se solicita === ELEVENLABS ===, las palabras habladas deben coincidir 1 a 1 con este guion limpio (solo agregando las etiquetas [...] en la versión de ElevenLabs).",
    ].join("\n"),
  },
  elevenlabs: {
    placeholderHint:
      "(Exactamente el mismo texto hablado en español, pero con etiquetas actorales en inglés entre corchetes en los momentos clave)",
    tagGuide: [
      "Reglas para === ELEVENLABS === (v3 / v4):",
      "- Conserva exactamente las mismas palabras habladas en español de la versión limpia.",
      "- Inserta instrucciones breves entre corchetes en INGLÉS justo antes de la frase donde cambie la emoción, el volumen, el ritmo o aparezca una reacción humana (por ejemplo: una emoción, una indicación de entrega/ritmo, o una pausa/reacción).",
      "- Úsalas con criterio actoral según la duración y el tono de la pieza, sin saturar cada línea.",
    ].join("\n"),
  },
  remotion: {
    schemaExample: JSON.stringify(
      {
        hook_badge: "<2-4 palabras o vacío>",
        hook_badge_style: "pill | neon_box | alert_banner",
        hook_shake: "<boolean>",
        accent_color: "#HEX_ALTO_CONTRASTE",
        color_grade: "neutral | cinematic_warm | dark_thriller | vibrant_pop | cyber_cool",
        vignette: "<number 0..0.85>",
        film_grain: "<number 0..0.25>",
        bottom_gradient: "<number 0..0.85>",
        progress_bar: "<boolean>",
        caption_style: "bold_outline | pill_dark | glow | kinetic_box",
        caption_font: "sans_bold | impact | geometric | editorial_serif",
        caption_size: "<number 44..82>",
        caption_animation: "pop_spring | slide_fade | karaoke_scale | snap",
        caption_uppercase: "<boolean>",
        caption_stroke_width: "<number 2..8>",
        captions_y: "<number 1240..1400>",
        words_per_group: "<number 1..4>",
        highlight_keywords: ["<palabras_clave_literales>"],
        default_transition:
          "cut | fade | slide_up | zoom_punch | flash_white | blur_dissolve | wipe_left | glitch | whip_pan | zoom_through | push_left",
        scene_transitions: ["<una_transicion_por_escena>"],
        impact_scenes: ["<ids_1_indexados>"],
        camera_intensity: "<number 0.5..1.6>",
        overlay_theme: "editorial_ink | cinematic_clean | neon_hud | bold_pop",
        motion_feel: "smooth | handheld | stopmotion",
        keyword_camera_pulse: "<boolean>",
        ambient_fx: "none | dust_motes | light_leak | tech_grid",
        sfx_volume: "<number 0..0.6>",
        music_volume: "<number 0..0.6>",
        music_ducking: "<number 0.15..0.85>",
      },
      null,
      2,
    ),
    notes: [
      "Notas para === REMOTION_JSON === (JSON válido estricto: sin comentarios, sin comas finales, usa EXACTAMENTE los tipos, rangos y valores permitidos):",
      "",
      "1. LEGIBILIDAD DE SUBTÍTULOS (1080x1920):",
      '- "caption_style": "bold_outline" | "pill_dark" | "glow" | "kinetic_box".',
      '- "caption_font": "sans_bold" | "impact" | "geometric" | "editorial_serif".',
      '- REGLA TAMAÑO vs. PALABRAS (evita desbordes): si "words_per_group" es 1-2 usa "caption_size" 64-78; si es 3 usa 54-62; si es 4 usa 46-54.',
      '- "caption_animation": "karaoke_scale" | "slide_fade" | "pop_spring" | "snap".',
      '- "caption_uppercase" (boolean) y "caption_stroke_width" (2 a 8).',
      '- "captions_y" (1050 a 1520; mantén entre 1240 y 1400 para respetar la Safe Zone).',
      '- "highlight_keywords": palabras clave literales de GUION_LIMPIO (sin signos de puntuación).',
      "",
      "2. CONTRASTE Y COLOR:",
      '- "accent_color": hex brillante y de alto contraste que armonice con el styleAnchor y el tema. PROHIBIDO usar colores oscuros.',
      '- "bottom_gradient" (0 a 0.85): usa >= 0.55 siempre que uses "bold_outline" o "glow" para garantizar contraste en el tercio inferior.',
      "",
      "3. HOOK, ATMÓSFERA Y RITMO VISUAL:",
      '- "hook_badge" (<= 22 caracteres, o "" si prefieres no mostrar badge) y "hook_badge_style" ("pill" | "neon_box" | "alert_banner").',
      '- "hook_shake" (boolean), "color_grade" ("neutral" | "cinematic_warm" | "dark_thriller" | "vibrant_pop" | "cyber_cool"), "vignette" (0 a 0.85), "film_grain" (0 a 0.25), "progress_bar" (boolean).',
      '- "default_transition" y "scene_transitions": array con exactamente una transición por escena del storyboard ("cut", "fade", "slide_up", "zoom_punch", "flash_white", "blur_dissolve", "wipe_left", "glitch", "whip_pan", "zoom_through", "push_left").',
      '- "impact_scenes": array de IDs de escena (1-indexado) donde la narrativa pida mayor énfasis visual.',
      '- "camera_intensity" (0.5 a 1.6): multiplicador del movimiento Ken Burns.',
      '- "overlay_theme": "editorial_ink" | "cinematic_clean" | "neon_hud" | "bold_pop" (elige el acabado gráfico que armonice con el styleAnchor).',
      '- "motion_feel": "smooth" | "handheld" | "stopmotion" (sensación física de cámara).',
      '- "keyword_camera_pulse" (boolean): micro-pulso de zoom sincronizado al pronunciar highlight_keywords.',
      '- "ambient_fx": "none" | "dust_motes" | "light_leak" | "tech_grid" (atmósfera viva sobre el video).',
      "",
      "4. AUDIO:",
      '- "music_volume" (0 a 0.6), "music_ducking" (0.15 a 0.85) y "sfx_volume" (0 a 0.6, efectos automáticos de transición/impacto/pop).',
    ].join("\n"),
  },
  storyboard: {
    schemaExample: JSON.stringify(
      {
        title: "<título corto y atractivo para Shorts/Reels/TikTok>",
        caption: "<descripción breve para redes + #hashtags_relevantes>",
        scenes: [
          {
            id: 1,
            start: "<segundos>",
            end: "<segundos>",
            use_character: "<boolean>",
            image_prompt:
              "Detailed vertical 9:16 scene prompt in English, no embedded text, leaving clean negative space in the lower third for subtitles...",
            camera_motion: "zoom_in | zoom_out | pan_left | pan_right | dolly_tilt | handheld_drift | crash_zoom",
            focus_point: "center | top | bottom | left | right",
            extra_frames_layout: "sequence | cascade",
            extra_frames: [
              {
                image_prompt: "<opcional: plano adicional consecutivo dentro de la misma escena>",
                use_character: "<boolean opcional>",
                camera_motion: "zoom_in | zoom_out | pan_left | pan_right | dolly_tilt | handheld_drift | crash_zoom",
                transition:
                  "cut | fade | slide_up | zoom_punch | flash_white | blur_dissolve | wipe_left | glitch | whip_pan | zoom_through | push_left",
              },
            ],
            overlays: [
              {
                type: "stat_callout | label_tag | emphasis_underline | emphasis_frame",
                text: "<texto corto opcional>",
                position: "top_left | top_right | center_top | mid_left | mid_right",
                at_ratio: "<number 0..0.85>",
              },
            ],
            insert: {
              image_prompt: "<opcional: 2da imagen en inglés para mostrar encima o en split>",
              style: "framed_card | split_screen | split_vertical | glass_panel | paper_cutout | polaroid",
              position: "top_left | top_right | center",
              enter_ratio: "<number 0..0.75>",
            },
          },
        ],
      },
      null,
      2,
    ),
    notes: [
      "Notas para === STORYBOARD_JSON === (JSON válido sin comentarios):",
      "- Divide el guion en tantas escenas como la narrativa necesite, variando libremente la duración de cada plano según el pulso de la historia, con tiempos continuos desde 0.0 hasta la duración total estimada del guion (luego se re-sincronizará automáticamente con el audio real).",
      '- "use_character": {{characterStatus}}. Tienes LIBERTAD CREATIVA total para decidir en cuántas y cuáles escenas aparece el anfitrión (true) según lo que mejor cuente la historia.',
      "- NARRATIVA VISUAL CON INTENCIÓN (cuando use_character es false): evita el relleno genérico; prioriza escenas concretas o metáforas visuales con propósito narrativo claro que dialoguen directamente con el guion.",
      "- PERSONAS SECUNDARIAS DEL MISMO UNIVERSO: Cuando una escena con use_character=false muestre otras personas, descríbelas explícitamente como personajes distintos en edad, rostro, vestimenta y rol, pertenecientes al MISMO UNIVERSO Y ESTÉTICA VISUAL que el personaje anfitrión (sin ser clones idénticos de él).",
      '- "image_prompt": SIEMPRE en INGLÉS, muy descriptivo (sujeto, acción, entorno, plano/encuadre). Ten en cuenta que nuestro sistema añadirá automáticamente al final este estilo maestro obligatorio: "{{styleAnchor}}". Por lo tanto, NO contradigas ese estilo ni repitas técnicas opuestas; deja espacio visual limpio en el tercio inferior para los subtítulos y sin texto embebido.',
      '- "camera_motion": "zoom_in" | "zoom_out" | "pan_left" | "pan_right" | "dolly_tilt" | "handheld_drift" | "crash_zoom".',
      '- "focus_point" (opcional): "center" | "top" | "bottom" | "left" | "right" (hacia dónde enfoca el zoom).',
      '- "extra_frames_layout" (opcional): "sequence" (cortes consecutivos) o "cascade" (la imagen anterior retrocede al fondo mientras la nueva entra encima con profundidad).',
      '- "extra_frames" (opcional): array de imágenes adicionales dentro de la misma escena (ideal para mostrar varias acciones, ángulos o detalles sin recortar imágenes).',
      '- "overlays" (opcional): elementos gráficos animados encima de la escena (cifras, etiquetas o énfasis visuales) solo cuando aporten claridad.',
      '- "insert" (opcional): segunda imagen complementaria (split_screen horizontal, split_vertical lado a lado, framed_card, glass_panel, paper_cutout o polaroid) generada en el mismo estilo.',
    ].join("\n"),
  },
  flow_visual: {
    schemaExample: JSON.stringify(
      {
        styleAnchor: "{{styleAnchor}}",
        characterPrefix: "<instrucción breve en inglés integrando al personaje en el styleAnchor>",
      },
      null,
      2,
    ),
    promptRules: [
      "Notas para === FLOW_VISUAL === (JSON válido sin comentarios, SIEMPRE en INGLÉS):",
      '- PRIORIDAD MÁXIMA — ESTILO MAESTRO FIJO ("styleAnchor"): El estilo visual definido por el usuario para TODAS las escenas (con o sin personaje) es:',
      '  "{{styleAnchor}}"',
      '- NO modifiques, no reescribas ni contradigas este "styleAnchor"; devuélvelo exactamente igual para mantener coherencia visual constante en todo el video.',
      '- "characterPrefix" (breve y preciso en inglés, terminado en punto): {{characterStatus}}. Debe instruir al generador de imágenes para mantener la identidad, rostro y rasgos del personaje de referencia mientras lo adapta e integra al 100% dentro de la estética, iluminación, sombras y universo de "{{styleAnchor}}".',
    ].join("\n"),
    styleAnchor: STYLE_ANCHOR,
    characterPrefix: CHARACTER_CONSISTENCY_PREFIX,
  },
  musica: {
    placeholderHint:
      "(Prompt instrumental en inglés para ACE-Step 1.5, duración suficiente para cubrir el guion con margen extra, sin comillas ni JSON)",
    promptRules: [
      "Notas para === MUSICA_PROMPT === (texto plano en INGLÉS para ACE-Step 1.5, SIN JSON ni comillas):",
      '- Describe una pista instrumental diseñada a la medida de "{{topic}}" con duración suficiente para cubrir todo el guion más un margen extra.',
      "- Elige libremente el género, atmósfera, instrumentación, tempo y arco dinámico que mejor acompañen la curva emocional de la pieza, manteniendo mezcla limpia en frecuencias medias para no competir con la voz en español.",
      "- Termina siempre indicando: NO vocals, NO lyrics.",
    ].join("\n"),
    template: [
      'Instrumental background track (~{{durationSeconds}}s) for a vertical explainer video about "{{topic}}".',
      'Script opening context: "{{hookSnippet}}..."',
      "Style: {{mood}}{{atmosphereHint}}; {{pacingHint}}.",
      "Clean, uncluttered mix leaving midrange space for Spanish voiceover, soft intro for the hook, steady loopable groove, NO vocals, NO lyrics, NO harsh leads.",
    ].join(" "),
    moods: {
      "curioso y dinámico":
        "curious, upbeat, inquisitive marimba plucks, soft analog synth pulse, crisp minimal percussion, 112 BPM",
      "misterio y urgencia":
        "mysterious, tense, cinematic low synth bass, subtle ticking percussion, atmospheric pads, 100 BPM",
      "educativo cercano":
        "warm, friendly, lo-fi acoustic guitar, soft Rhodes electric piano, gentle groove, 95 BPM",
      "humorístico e irónico":
        "playful, quirky, pizzicato strings, bouncy bassline, lighthearted woodwinds, 118 BPM",
    },
  },
};

const GLOBAL_FORMATS_PATH = path.join(PATHS.root, "config", "global_formats.json");

function cloneDefaults(): ModularFormats {
  return JSON.parse(JSON.stringify(DEFAULT_GLOBAL_FORMATS)) as ModularFormats;
}

function mergeFormats(base: ModularFormats, override?: PartialModularFormats | null): ModularFormats {
  const result = JSON.parse(JSON.stringify(base)) as ModularFormats;
  if (!override || typeof override !== "object") return result;

  (Object.keys(DEFAULT_GLOBAL_FORMATS) as FormatModuleKey[]).forEach((key) => {
    const patch = override[key];
    if (patch && typeof patch === "object") {
      if (key === "musica") {
        const musicPatch = patch as Partial<MusicaFormat>;
        result.musica = {
          placeholderHint:
            typeof musicPatch.placeholderHint === "string"
              ? musicPatch.placeholderHint
              : result.musica.placeholderHint,
          promptRules:
            typeof musicPatch.promptRules === "string"
              ? musicPatch.promptRules
              : result.musica.promptRules,
          template:
            typeof musicPatch.template === "string"
              ? musicPatch.template
              : result.musica.template,
          moods:
            musicPatch.moods && typeof musicPatch.moods === "object"
              ? { ...result.musica.moods, ...musicPatch.moods }
              : result.musica.moods,
        };
      } else {
        Object.assign(result[key], patch);
      }
    }
  });

  return result;
}

async function readJsonFileSafe<T>(filePath: string): Promise<T | null> {
  try {
    const raw = await fsp.readFile(filePath, "utf-8");
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export async function getGlobalFormats(): Promise<ModularFormats> {
  const saved = await readJsonFileSafe<PartialModularFormats>(GLOBAL_FORMATS_PATH);
  return mergeFormats(cloneDefaults(), saved);
}

export async function saveGlobalFormatModule<K extends FormatModuleKey>(
  moduleKey: K,
  value: Partial<ModularFormats[K]>,
): Promise<ModularFormats> {
  const current = await getGlobalFormats();
  const updated = mergeFormats(current, { [moduleKey]: value } as PartialModularFormats);
  await fsp.mkdir(path.dirname(GLOBAL_FORMATS_PATH), { recursive: true });
  await fsp.writeFile(GLOBAL_FORMATS_PATH, JSON.stringify(updated, null, 2), "utf-8");
  return updated;
}

export async function resetGlobalFormatModule(moduleKey?: FormatModuleKey): Promise<ModularFormats> {
  const defaults = cloneDefaults();
  if (!moduleKey) {
    if (fs.existsSync(GLOBAL_FORMATS_PATH)) {
      await fsp.unlink(GLOBAL_FORMATS_PATH);
    }
    return defaults;
  }
  const current = await getGlobalFormats();
  (current as unknown as Record<string, unknown>)[moduleKey] = defaults[moduleKey];
  await fsp.mkdir(path.dirname(GLOBAL_FORMATS_PATH), { recursive: true });
  await fsp.writeFile(GLOBAL_FORMATS_PATH, JSON.stringify(current, null, 2), "utf-8");
  return current;
}

export async function getProjectFormatState(projectRoot: string): Promise<{
  global: ModularFormats;
  overrides: PartialModularFormats;
  effective: ModularFormats;
  customized: Record<FormatModuleKey, boolean>;
}> {
  const formatsFile = path.join(projectRoot, "formats.json");
  const [global, savedOverrides] = await Promise.all([
    getGlobalFormats(),
    readJsonFileSafe<PartialModularFormats>(formatsFile),
  ]);
  const overrides = savedOverrides && typeof savedOverrides === "object" ? savedOverrides : {};
  const effective = mergeFormats(global, overrides);
  const customized = {} as Record<FormatModuleKey, boolean>;
  for (const meta of FORMAT_MODULE_META) {
    const ov = overrides[meta.key];
    customized[meta.key] = Boolean(ov && typeof ov === "object" && Object.keys(ov).length > 0);
  }
  return { global, overrides, effective, customized };
}

export async function saveProjectFormatModule<K extends FormatModuleKey>(
  projectRoot: string,
  moduleKey: K,
  value: Partial<ModularFormats[K]>,
): Promise<ModularFormats> {
  const formatsFile = path.join(projectRoot, "formats.json");
  const existing = (await readJsonFileSafe<PartialModularFormats>(formatsFile)) || {};
  existing[moduleKey] = value;
  await fsp.mkdir(projectRoot, { recursive: true });
  await fsp.writeFile(formatsFile, JSON.stringify(existing, null, 2), "utf-8");
  const state = await getProjectFormatState(projectRoot);
  return state.effective;
}

export async function resetProjectFormatModule(
  projectRoot: string,
  moduleKey?: FormatModuleKey,
): Promise<ModularFormats> {
  const formatsFile = path.join(projectRoot, "formats.json");
  if (!moduleKey) {
    if (fs.existsSync(formatsFile)) {
      await fsp.unlink(formatsFile);
    }
    return getGlobalFormats();
  }
  const existing = (await readJsonFileSafe<PartialModularFormats>(formatsFile)) || {};
  delete existing[moduleKey];
  if (Object.keys(existing).length === 0) {
    if (fs.existsSync(formatsFile)) {
      await fsp.unlink(formatsFile);
    }
  } else {
    await fsp.writeFile(formatsFile, JSON.stringify(existing, null, 2), "utf-8");
  }
  const state = await getProjectFormatState(projectRoot);
  return state.effective;
}

export function applyTemplateVars(
  template: string,
  vars: Record<string, string | number>,
): string {
  return template
    .replace(/\{\{(\w+)\}\}/g, (_, key: string) =>
      key in vars ? String(vars[key]) : `{{${key}}}`,
    )
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
