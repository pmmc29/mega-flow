export interface WordTimestamp {
  word: string;
  start: number;
  end: number;
}

export interface TranscriptionResult {
  duration: number;
  words: WordTimestamp[];
  source?: "whisper" | "estimated";
}

export type CameraMotion =
  | "zoom_in"
  | "zoom_out"
  | "pan_left"
  | "pan_right"
  | "dolly_tilt"
  | "handheld_drift"
  | "crash_zoom";

export type OverlayTheme =
  | "editorial_ink"
  | "cinematic_clean"
  | "neon_hud"
  | "bold_pop";

export type MotionFeel = "smooth" | "handheld" | "stopmotion";

export type SceneOverlayType =
  | "stat_callout"
  | "label_tag"
  | "emphasis_underline"
  | "emphasis_frame";

export type OverlayPosition =
  | "top_left"
  | "top_right"
  | "center_top"
  | "mid_left"
  | "mid_right";

export type SceneInsertStyle =
  | "framed_card"
  | "split_screen"
  | "split_vertical"
  | "glass_panel"
  | "paper_cutout"
  | "polaroid";

export type SceneInsertPosition = "top_left" | "top_right" | "center";

export type FocusPoint = "center" | "top" | "bottom" | "left" | "right";
export type MultiFrameLayout = "sequence" | "cascade";
export type AmbientFxType = "none" | "dust_motes" | "light_leak" | "tech_grid";

export interface SceneOverlay {
  type: SceneOverlayType;
  text?: string;
  position?: OverlayPosition;
  at_ratio?: number;
}

export interface SceneInsert {
  image_prompt: string;
  style?: SceneInsertStyle;
  position?: SceneInsertPosition;
  enter_ratio?: number;
}

export interface SceneSubFrame {
  image_prompt: string;
  use_character?: boolean;
  camera_motion?: CameraMotion;
  transition?: RemotionTransition;
}

export interface Scene {
  id: number;
  start: number;
  end: number;
  use_character: boolean;
  image_prompt: string;
  camera_motion: CameraMotion;
  focus_point?: FocusPoint;
  extra_frames?: SceneSubFrame[];
  extra_frames_layout?: MultiFrameLayout;
  overlays?: SceneOverlay[];
  insert?: SceneInsert;
}

export interface Storyboard {
  title: string;
  caption: string;
  scenes: Scene[];
}

export type MasterPromptModuleKey =
  | "guion_limpio"
  | "elevenlabs"
  | "remotion"
  | "flow_visual"
  | "musica"
  | "storyboard";

export interface ScriptGenerationOptions {
  topic: string;
  durationSeconds: number;
  tone?: string;
  customInstructions?: string;
  hasCharacter?: boolean;
  includeModules?: MasterPromptModuleKey[];
}

export interface GeneratedScript {
  title: string;
  retention_structure: {
    hook: string;
    tension: string;
    beats: string[];
    climax: string;
    loop_cta: string;
  };
  clean_script: string;
  elevenlabs_script: string;
}

export type RemotionTransition =
  | "cut"
  | "fade"
  | "slide_up"
  | "zoom_punch"
  | "flash_white"
  | "blur_dissolve"
  | "wipe_left"
  | "glitch"
  | "whip_pan"
  | "zoom_through"
  | "push_left";

export type CaptionStyle = "bold_outline" | "pill_dark" | "glow" | "kinetic_box";
export type CaptionFont = "sans_bold" | "impact" | "geometric" | "editorial_serif";
export type CaptionAnimation = "pop_spring" | "slide_fade" | "karaoke_scale" | "snap";
export type HookBadgeStyle = "pill" | "neon_box" | "alert_banner";
export type ColorGradePreset =
  | "neutral"
  | "cinematic_warm"
  | "dark_thriller"
  | "vibrant_pop"
  | "cyber_cool";

export interface RemotionVisualConfig {
  hook_badge?: string;
  hook_badge_style?: HookBadgeStyle;
  hook_shake: boolean;
  accent_color: string;
  color_grade?: ColorGradePreset;
  vignette: number;
  film_grain?: number;
  bottom_gradient?: number;
  progress_bar?: boolean;
  caption_style: CaptionStyle;
  caption_font?: CaptionFont;
  caption_size?: number;
  caption_animation?: CaptionAnimation;
  caption_uppercase?: boolean;
  caption_stroke_width?: number;
  captions_y?: number;
  words_per_group?: number;
  highlight_keywords?: string[];
  default_transition: RemotionTransition;
  scene_transitions?: RemotionTransition[];
  impact_scenes?: number[];
  camera_intensity?: number;
  overlay_theme?: OverlayTheme;
  motion_feel?: MotionFeel;
  keyword_camera_pulse?: boolean;
  ambient_fx?: AmbientFxType;
  sfx_volume?: number;
  music_volume?: number;
  music_ducking?: number;
}
