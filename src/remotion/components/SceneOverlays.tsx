import React from "react";
import {
  AbsoluteFill,
  Easing,
  Img,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type {
  MotionFeel,
  OverlayPosition,
  OverlayTheme,
  SceneInsert,
  SceneInsertPosition,
  SceneInsertStyle,
  SceneOverlay,
} from "../../types/pipeline.js";

export interface SceneOverlaysProps {
  overlays?: SceneOverlay[];
  insert?: SceneInsert;
  insertSrc?: string;
  durationInFrames: number;
  accentColor: string;
  overlayTheme?: OverlayTheme;
  motionFeel?: MotionFeel;
}

function getOverlayPositionStyle(pos: OverlayPosition = "top_right"): React.CSSProperties {
  switch (pos) {
    case "top_left":
      return { top: 210, left: 64, alignItems: "flex-start" };
    case "top_right":
      return { top: 210, right: 64, alignItems: "flex-end" };
    case "center_top":
      return { top: 220, left: 72, right: 72, alignItems: "center" };
    case "mid_left":
      return { top: 540, left: 64, alignItems: "flex-start" };
    case "mid_right":
      return { top: 540, right: 64, alignItems: "flex-end" };
  }
}

function getInsertPositionStyle(
  pos: SceneInsertPosition = "top_right",
  style: SceneInsertStyle = "framed_card",
): React.CSSProperties {
  if (style === "split_screen") {
    return {
      top: 0,
      left: 0,
      right: 0,
      height: "48%",
    };
  }
  if (style === "split_vertical") {
    return {
      top: 0,
      right: 0,
      width: "50%",
      height: "100%",
    };
  }
  if (pos === "top_left") {
    return { top: 220, left: 56, width: 430, height: 540 };
  }
  if (pos === "center") {
    return { top: 260, left: "50%", width: 520, height: 640, marginLeft: -260 };
  }
  return { top: 220, right: 56, width: 430, height: 540 };
}

function getThemeCardStyle(
  theme: OverlayTheme,
  accentColor: string,
  variant: "stat_callout" | "label_tag",
): React.CSSProperties {
  const isStat = variant === "stat_callout";

  if (theme === "cinematic_clean") {
    return {
      backgroundColor: "rgba(10, 14, 22, 0.72)",
      backdropFilter: "blur(10px)",
      border: `1.5px solid ${isStat ? accentColor : "rgba(255,255,255,0.28)"}`,
      borderRadius: 14,
      padding: isStat ? "16px 26px" : "10px 20px",
      color: isStat ? accentColor : "#F8FAFC",
      boxShadow: "0 12px 32px rgba(0,0,0,0.45)",
      fontFamily: "'Plus Jakarta Sans', 'Inter', system-ui, sans-serif",
      fontWeight: isStat ? 900 : 700,
      fontSize: isStat ? 44 : 26,
      letterSpacing: isStat ? "-0.01em" : "0.06em",
      textTransform: isStat ? "none" : "uppercase",
    };
  }

  if (theme === "neon_hud") {
    return {
      backgroundColor: "rgba(5, 8, 16, 0.86)",
      border: `2px solid ${accentColor}`,
      borderRadius: 8,
      padding: isStat ? "14px 24px" : "9px 18px",
      color: isStat ? "#FFFFFF" : accentColor,
      boxShadow: `0 0 22px ${accentColor}66, inset 0 0 12px ${accentColor}22`,
      fontFamily: "'Montserrat', 'Inter', system-ui, sans-serif",
      fontWeight: 800,
      fontSize: isStat ? 42 : 24,
      letterSpacing: "0.08em",
      textTransform: "uppercase",
    };
  }

  if (theme === "bold_pop") {
    return {
      backgroundColor: isStat ? accentColor : "#111827",
      border: "4px solid #09090B",
      borderRadius: 16,
      padding: isStat ? "14px 26px" : "10px 20px",
      color: isStat ? "#09090B" : "#FFFFFF",
      boxShadow: "6px 6px 0px #09090B",
      fontFamily: "'Anton', 'Impact', system-ui, sans-serif",
      fontWeight: 900,
      fontSize: isStat ? 48 : 28,
      letterSpacing: "0.04em",
      textTransform: "uppercase",
    };
  }

  // editorial_ink (default)
  return {
    backgroundColor: isStat ? "#FAF6EE" : "#18212F",
    border: `3px solid ${isStat ? "#18212F" : accentColor}`,
    borderRadius: 10,
    padding: isStat ? "14px 24px" : "9px 18px",
    color: isStat ? "#18212F" : "#FAF6EE",
    boxShadow: `5px 5px 0px ${isStat ? accentColor : "rgba(0,0,0,0.45)"}`,
    fontFamily: "'Playfair Display', 'Georgia', serif",
    fontWeight: 900,
    fontSize: isStat ? 44 : 26,
    letterSpacing: "0.03em",
  };
}

function getInsertContainerStyle(
  style: SceneInsertStyle,
  accentColor: string,
): React.CSSProperties {
  if (style === "paper_cutout") {
    return {
      padding: 12,
      backgroundColor: "#FAF4E8",
      border: "3px solid #1B2432",
      borderRadius: 6,
      boxShadow: "0 18px 38px rgba(0,0,0,0.52)",
    };
  }
  if (style === "polaroid") {
    return {
      padding: "14px 14px 48px 14px",
      backgroundColor: "#F9FAFB",
      borderRadius: 4,
      boxShadow: "0 20px 42px rgba(0,0,0,0.58)",
    };
  }
  if (style === "glass_panel") {
    return {
      padding: 6,
      backgroundColor: "rgba(15, 23, 42, 0.45)",
      border: `2px solid ${accentColor}AA`,
      borderRadius: 18,
      boxShadow: `0 18px 40px rgba(0,0,0,0.55), 0 0 24px ${accentColor}33`,
    };
  }
  if (style === "split_screen") {
    return {
      borderBottom: `4px solid ${accentColor}`,
      boxShadow: "0 14px 36px rgba(0,0,0,0.55)",
    };
  }
  if (style === "split_vertical") {
    return {
      borderLeft: `4px solid ${accentColor}`,
      boxShadow: "-12px 0 32px rgba(0,0,0,0.55)",
    };
  }
  // framed_card (universal)
  return {
    padding: 4,
    backgroundColor: "rgba(12, 16, 24, 0.85)",
    border: "2px solid rgba(255,255,255,0.28)",
    borderRadius: 16,
    boxShadow: "0 18px 42px rgba(0,0,0,0.6)",
  };
}

export const SceneOverlays: React.FC<SceneOverlaysProps> = ({
  overlays,
  insert,
  insertSrc,
  durationInFrames,
  accentColor,
  overlayTheme = "editorial_ink",
  motionFeel = "smooth",
}) => {
  const rawFrame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const frame = motionFeel === "stopmotion" ? Math.floor(rawFrame / 2) * 2 : rawFrame;
  const safeDuration = Math.max(1, durationInFrames);

  const renderInsert = () => {
    if (!insert || !insertSrc) return null;
    const style: SceneInsertStyle = insert.style ?? "framed_card";
    const position: SceneInsertPosition = insert.position ?? "top_right";
    const enterFrame = Math.min(
      Math.max(0, safeDuration - 12),
      Math.round(Math.max(0, Math.min(0.75, insert.enter_ratio ?? 0.22)) * safeDuration),
    );
    const localFrame = Math.max(0, frame - enterFrame);
    if (frame < enterFrame) return null;

    const progress = spring({
      frame: localFrame,
      fps,
      config: { damping: 14, stiffness: 150, mass: 0.75 },
    });

    const exitStart = Math.max(enterFrame + 6, safeDuration - 7);
    const exitOpacity =
      frame >= exitStart
        ? interpolate(frame, [exitStart, safeDuration], [1, 0], {
            extrapolateRight: "clamp",
          })
        : 1;

    const posStyle = getInsertPositionStyle(position, style);
    const containerStyle = getInsertContainerStyle(style, accentColor);

    if (style === "split_screen" || style === "split_vertical") {
      const revealPct = interpolate(progress, [0, 1], [100, 0], {
        extrapolateRight: "clamp",
      });
      const clipPath =
        style === "split_vertical"
          ? `inset(0 0 0 ${revealPct}%)`
          : `inset(0 0 ${revealPct}% 0)`;
      return (
        <div
          style={{
            position: "absolute",
            ...posStyle,
            ...containerStyle,
            overflow: "hidden",
            opacity: exitOpacity,
            clipPath,
            pointerEvents: "none",
          }}
        >
          <Img
            src={insertSrc}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        </div>
      );
    }

    const baseTilt =
      style === "paper_cutout" ? -2.4 : style === "polaroid" ? 2.2 : 0;
    const slideOffset =
      position === "top_left"
        ? interpolate(progress, [0, 1], [-80, 0])
        : position === "top_right"
          ? interpolate(progress, [0, 1], [80, 0])
          : 0;
    const scale = interpolate(progress, [0, 1], [0.84, 1]);

    return (
      <div
        style={{
          position: "absolute",
          ...posStyle,
          ...containerStyle,
          opacity: Math.min(1, progress * 1.4) * exitOpacity,
          transform: `translateX(${slideOffset}px) scale(${scale}) rotate(${baseTilt}deg)`,
          overflow: "hidden",
          pointerEvents: "none",
        }}
      >
        <Img
          src={insertSrc}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            borderRadius: style === "glass_panel" || style === "framed_card" ? 12 : 2,
          }}
        />
      </div>
    );
  };

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {renderInsert()}

      {(overlays ?? []).map((item, idx) => {
        const atFrame = Math.min(
          Math.max(0, safeDuration - 8),
          Math.round(Math.max(0, Math.min(0.85, item.at_ratio ?? 0.12)) * safeDuration),
        );
        if (frame < atFrame) return null;

        const localFrame = frame - atFrame;
        const enterSpring = spring({
          frame: localFrame,
          fps,
          config: { damping: 13, stiffness: 175, mass: 0.65 },
        });
        const exitStart = Math.max(atFrame + 6, safeDuration - 6);
        const exitOpacity =
          frame >= exitStart
            ? interpolate(frame, [exitStart, safeDuration], [1, 0], {
                extrapolateRight: "clamp",
              })
            : 1;

        const posStyle = getOverlayPositionStyle(item.position ?? "top_right");

        if (item.type === "emphasis_underline") {
          const strokeLen = 320;
          const dashOffset = interpolate(
            localFrame,
            [0, 14],
            [strokeLen, 0],
            { easing: Easing.out(Easing.cubic), extrapolateRight: "clamp" },
          );
          const isInk = overlayTheme === "editorial_ink" || overlayTheme === "bold_pop";
          return (
            <div
              key={`ov-${idx}`}
              style={{
                position: "absolute",
                ...posStyle,
                display: "flex",
                flexDirection: "column",
                opacity: exitOpacity,
              }}
            >
              <svg width="260" height="28" viewBox="0 0 260 28" fill="none">
                <path
                  d={isInk ? "M6 20 Q 130 4 254 16" : "M6 14 L 254 14"}
                  stroke={accentColor}
                  strokeWidth={isInk ? 7 : 5}
                  strokeLinecap="round"
                  strokeDasharray={strokeLen}
                  strokeDashoffset={dashOffset}
                />
              </svg>
            </div>
          );
        }

        if (item.type === "emphasis_frame") {
          const drawPct = interpolate(localFrame, [0, 12], [0, 1], {
            easing: Easing.out(Easing.cubic),
            extrapolateRight: "clamp",
          });
          const frameRadius = overlayTheme === "cinematic_clean" ? 16 : 6;
          return (
            <div
              key={`ov-${idx}`}
              style={{
                position: "absolute",
                top: 200,
                left: 84,
                right: 84,
                height: 680,
                border: `3px solid ${accentColor}`,
                borderRadius: frameRadius,
                opacity: drawPct * 0.72 * exitOpacity,
                transform: `scale(${interpolate(drawPct, [0, 1], [1.06, 1])})`,
                boxShadow:
                  overlayTheme === "neon_hud" ? `0 0 24px ${accentColor}55` : undefined,
              }}
            />
          );
        }

        if (!item.text?.trim()) return null;

        const cardStyle = getThemeCardStyle(overlayTheme, accentColor, item.type);
        const tilt =
          overlayTheme === "editorial_ink" || overlayTheme === "bold_pop"
            ? idx % 2 === 0
              ? -1.8
              : 1.6
            : 0;
        const scale = interpolate(enterSpring, [0, 1], [0.78, 1]);
        const translateY = interpolate(enterSpring, [0, 1], [22, 0]);

        return (
          <div
            key={`ov-${idx}`}
            style={{
              position: "absolute",
              ...posStyle,
              display: "flex",
              flexDirection: "column",
              opacity: Math.min(1, enterSpring * 1.4) * exitOpacity,
              transform: `translateY(${translateY}px) scale(${scale}) rotate(${tilt}deg)`,
            }}
          >
            <div style={cardStyle}>{item.text.trim()}</div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
