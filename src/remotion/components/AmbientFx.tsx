import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import type { AmbientFxType } from "../../types/pipeline.js";

export interface AmbientFxProps {
  type: AmbientFxType;
  accentColor: string;
}

const MOTES = Array.from({ length: 18 }, (_, i) => ({
  id: i,
  baseX: ((i * 193) % 980) + 50,
  baseY: ((i * 317) % 1820) + 50,
  size: 4 + (i % 4) * 2.5,
  speedY: 0.55 + (i % 5) * 0.25,
  speedX: ((i % 3) - 1) * 0.32,
  phase: i * 0.85,
  alpha: 0.14 + (i % 4) * 0.05,
}));

export const AmbientFx: React.FC<AmbientFxProps> = ({ type, accentColor }) => {
  const frame = useCurrentFrame();

  if (type === "none") {
    return null;
  }

  if (type === "dust_motes") {
    return (
      <AbsoluteFill style={{ pointerEvents: "none", overflow: "hidden" }}>
        {MOTES.map((m) => {
          const y = (m.baseY - frame * m.speedY + 1920) % 1920;
          const x =
            (m.baseX + frame * m.speedX + Math.sin(frame * 0.03 + m.phase) * 18 + 1080) %
            1080;
          const flicker = 0.65 + 0.35 * Math.sin(frame * 0.06 + m.phase);
          return (
            <div
              key={m.id}
              style={{
                position: "absolute",
                left: x,
                top: y,
                width: m.size,
                height: m.size,
                borderRadius: "50%",
                backgroundColor: m.id % 5 === 0 ? accentColor : "#FFFBEB",
                opacity: m.alpha * flicker,
                filter: "blur(1.2px)",
              }}
            />
          );
        })}
      </AbsoluteFill>
    );
  }

  if (type === "light_leak") {
    const driftX = 50 + Math.sin(frame * 0.025) * 32;
    const driftY = 18 + Math.cos(frame * 0.02) * 14;
    const pulse = 0.14 + 0.08 * Math.sin(frame * 0.04);
    return (
      <AbsoluteFill
        style={{
          pointerEvents: "none",
          mixBlendMode: "screen",
          opacity: pulse,
          background: `radial-gradient(circle at ${driftX}% ${driftY}%, ${accentColor}AA 0%, rgba(255,190,120,0.35) 28%, rgba(0,0,0,0) 64%)`,
        }}
      />
    );
  }

  // tech_grid
  const scanY = (frame * 5) % 1920;
  return (
    <AbsoluteFill style={{ pointerEvents: "none", overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          opacity: 0.07,
          backgroundImage: `linear-gradient(${accentColor}44 1px, transparent 1px), linear-gradient(90deg, ${accentColor}44 1px, transparent 1px)`,
          backgroundSize: "72px 72px",
          backgroundPosition: `0px ${(frame * 0.5) % 72}px`,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: scanY,
          height: 3,
          background: `linear-gradient(90deg, transparent 0%, ${accentColor}55 50%, transparent 100%)`,
          opacity: 0.45,
        }}
      />
    </AbsoluteFill>
  );
};
