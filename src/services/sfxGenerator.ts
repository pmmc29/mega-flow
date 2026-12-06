import { spawn } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import ffmpegStatic from "ffmpeg-static";
import { PATHS } from "../config/styleConfig.js";

export type SfxKey = "whoosh" | "impact" | "pop" | "glitch";

const SFX_SPECS: Record<SfxKey, { filterInput: string; audioFilter: string }> = {
  whoosh: {
    filterInput: "anoisesrc=d=0.34:c=pink:r=44100:a=0.55",
    audioFilter:
      "bandpass=f=780:w=520,afade=t=in:st=0:d=0.09,afade=t=out:st=0.14:d=0.20",
  },
  impact: {
    filterInput: "aevalsrc=0.65*sin(2*PI*(95-55*t/0.36)*t):s=44100:d=0.36",
    audioFilter:
      "lowpass=f=220,afade=t=in:st=0:d=0.01,afade=t=out:st=0.04:d=0.32",
  },
  pop: {
    filterInput: "aevalsrc=0.45*sin(2*PI*(620-260*t/0.14)*t):s=44100:d=0.14",
    audioFilter: "afade=t=in:st=0:d=0.008,afade=t=out:st=0.025:d=0.115",
  },
  glitch: {
    filterInput: "anoisesrc=d=0.18:c=white:r=44100:a=0.35",
    audioFilter:
      "highpass=f=1800,lowpass=f=5200,afade=t=in:st=0:d=0.005,afade=t=out:st=0.06:d=0.12",
  },
};

function runFfmpegSfx(
  ffmpegBin: string,
  filterInput: string,
  audioFilter: string,
  outPath: string,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(ffmpegBin, [
      "-y",
      "-f",
      "lavfi",
      "-i",
      filterInput,
      "-af",
      audioFilter,
      "-c:a",
      "libmp3lame",
      "-b:a",
      "128k",
      outPath,
    ]);
    let stderr = "";
    proc.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    proc.on("error", reject);
    proc.on("close", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg SFX error (${code}): ${stderr.slice(-240)}`));
    });
  });
}

/**
 * Ensures cached subtle SFX MP3 files exist in `assets/sfx/`
 * (users can drop custom `whoosh.mp3`, `impact.mp3`, `pop.mp3`, `glitch.mp3` to override).
 */
export async function ensureSfxLibrary(): Promise<Partial<Record<SfxKey, string>>> {
  const sfxDir = path.join(PATHS.root, "assets", "sfx");
  await fsp.mkdir(sfxDir, { recursive: true });
  const ffmpegBin = ffmpegStatic as unknown as string | null;

  const available: Partial<Record<SfxKey, string>> = {};
  for (const key of Object.keys(SFX_SPECS) as SfxKey[]) {
    const outPath = path.join(sfxDir, `${key}.mp3`);
    if (fs.existsSync(outPath)) {
      available[key] = outPath;
      continue;
    }
    if (!ffmpegBin) continue;

    try {
      const spec = SFX_SPECS[key];
      await runFfmpegSfx(ffmpegBin, spec.filterInput, spec.audioFilter, outPath);
      if (fs.existsSync(outPath)) {
        available[key] = outPath;
      }
    } catch (err) {
      console.warn(
        `[SFX] No se pudo generar ${key}.mp3: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  return available;
}
