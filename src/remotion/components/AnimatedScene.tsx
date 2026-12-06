import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, useCurrentFrame } from "remotion";
import type {
  CameraMotion,
  FocusPoint,
  MotionFeel,
  RemotionTransition,
} from "../../types/pipeline.js";

export interface AnimatedSceneProps {
  src: string;
  durationInFrames: number;
  cameraMotion: CameraMotion;
  focusPoint?: FocusPoint;
  transition?: RemotionTransition;
  exitTransition?: RemotionTransition;
  hookShake?: boolean;
  cameraIntensity?: number;
  isImpactScene?: boolean;
  motionFeel?: MotionFeel;
  keywordPulseFrames?: number[];
  cascadeRecede?: boolean;
  cascadeStartFrame?: number;
}

function getTransformOrigin(focusPoint: FocusPoint = "center"): string {
  switch (focusPoint) {
    case "top":
      return "center 22%";
    case "bottom":
      return "center 78%";
    case "left":
      return "25% center";
    case "right":
      return "75% center";
    default:
      return "center center";
  }
}

export const AnimatedScene: React.FC<AnimatedSceneProps> = ({
  src,
  durationInFrames,
  cameraMotion,
  focusPoint = "center",
  transition = "cut",
  exitTransition,
  hookShake = false,
  cameraIntensity = 1.0,
  isImpactScene = false,
  motionFeel = "smooth",
  keywordPulseFrames,
  cascadeRecede = false,
  cascadeStartFrame = 0,
}) => {
  const rawFrame = useCurrentFrame();
  const frame = motionFeel === "stopmotion" ? Math.floor(rawFrame / 2) * 2 : rawFrame;
  const safeDuration = Math.max(1, durationInFrames);
  const intensity = Math.max(0.5, Math.min(1.6, cameraIntensity));

  let scale = 1;
  let translateX = 0;
  let translateY = 0;
  let rotateDeg = 0;
  let rotate3dX = 0;
  let rotate3dY = 0;
  let opacity = 1;
  let blurPx = 0;
  let clipPath: string | undefined;
  let flashOpacity = 0;
  let extraFilter = "";

  const zoomDelta = 0.12 * intensity;
  const panDelta = 28 * intensity;

  if (cameraMotion === "zoom_in") {
    scale = interpolate(frame, [0, safeDuration], [1.0, 1.0 + zoomDelta], {
      easing: Easing.inOut(Easing.quad),
      extrapolateRight: "clamp",
    });
  } else if (cameraMotion === "zoom_out") {
    scale = interpolate(frame, [0, safeDuration], [1.0 + zoomDelta, 1.0], {
      easing: Easing.inOut(Easing.quad),
      extrapolateRight: "clamp",
    });
  } else if (cameraMotion === "pan_left") {
    scale = 1.0 + Math.max(0.08, zoomDelta * 0.85);
    translateX = interpolate(frame, [0, safeDuration], [panDelta, -panDelta], {
      easing: Easing.inOut(Easing.sin),
      extrapolateRight: "clamp",
    });
  } else if (cameraMotion === "pan_right") {
    scale = 1.0 + Math.max(0.08, zoomDelta * 0.85);
    translateX = interpolate(frame, [0, safeDuration], [-panDelta, panDelta], {
      easing: Easing.inOut(Easing.sin),
      extrapolateRight: "clamp",
    });
  } else if (cameraMotion === "dolly_tilt") {
    scale = interpolate(frame, [0, safeDuration], [1.03, 1.04 + zoomDelta * 0.9], {
      easing: Easing.inOut(Easing.quad),
      extrapolateRight: "clamp",
    });
    rotate3dY = interpolate(frame, [0, safeDuration], [-2.2 * intensity, 2.2 * intensity], {
      easing: Easing.inOut(Easing.sin),
      extrapolateRight: "clamp",
    });
    rotate3dX = interpolate(frame, [0, safeDuration], [1.2 * intensity, -1.0 * intensity], {
      easing: Easing.inOut(Easing.sin),
      extrapolateRight: "clamp",
    });
  } else if (cameraMotion === "handheld_drift") {
    scale = 1.05 + 0.03 * intensity * Math.sin((frame / safeDuration) * Math.PI);
    translateX = Math.sin(frame * 0.085) * 9 * intensity + Math.cos(frame * 0.037) * 5;
    translateY = Math.cos(frame * 0.072) * 7 * intensity + Math.sin(frame * 0.041) * 4;
    rotateDeg = Math.sin(frame * 0.06) * 0.55 * intensity;
  } else if (cameraMotion === "crash_zoom") {
    const punchFrames = Math.min(12, safeDuration);
    const punch = interpolate(frame, [0, punchFrames], [1.24, 1.04], {
      easing: Easing.out(Easing.exp),
      extrapolateRight: "clamp",
    });
    const tail = interpolate(frame, [punchFrames, safeDuration], [1.0, 1.0 + zoomDelta * 0.45], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    });
    scale = punch * tail;
  }

  if (motionFeel === "handheld" && cameraMotion !== "handheld_drift") {
    scale = Math.max(scale, 1.03);
    translateX += Math.sin(frame * 0.09) * 4.5;
    translateY += Math.cos(frame * 0.075) * 3.5;
    rotateDeg += Math.sin(frame * 0.055) * 0.32;
  } else if (motionFeel === "stopmotion") {
    scale = Math.max(scale, 1.02);
    const step = Math.floor(rawFrame / 2);
    translateX += ((step * 7) % 3 - 1) * 1.3;
    translateY += ((step * 11) % 3 - 1) * 1.1;
    rotateDeg += ((step * 5) % 3 - 1) * 0.22;
  }

  if (keywordPulseFrames && keywordPulseFrames.length > 0) {
    for (const kf of keywordPulseFrames) {
      if (rawFrame >= kf && rawFrame <= kf + 8) {
        const pulse = interpolate(rawFrame, [kf, kf + 3, kf + 8], [1.0, 1.03, 1.0], {
          easing: Easing.out(Easing.quad),
          extrapolateRight: "clamp",
        });
        scale *= pulse;
        break;
      }
    }
  }

  const transitionFrames = Math.min(9, safeDuration);
  if (transition === "fade") {
    opacity = interpolate(rawFrame, [0, transitionFrames], [0, 1], {
      easing: Easing.out(Easing.quad),
      extrapolateRight: "clamp",
    });
  } else if (transition === "slide_up") {
    opacity = interpolate(rawFrame, [0, transitionFrames], [0.2, 1], {
      easing: Easing.out(Easing.cubic),
      extrapolateRight: "clamp",
    });
    translateY += interpolate(rawFrame, [0, transitionFrames], [72, 0], {
      easing: Easing.out(Easing.cubic),
      extrapolateRight: "clamp",
    });
  } else if (transition === "zoom_punch") {
    const punchScale = interpolate(rawFrame, [0, transitionFrames], [1.22, 1.0], {
      easing: Easing.out(Easing.exp),
      extrapolateRight: "clamp",
    });
    scale *= punchScale;
  } else if (transition === "flash_white") {
    flashOpacity = interpolate(rawFrame, [0, Math.min(8, safeDuration)], [0.92, 0], {
      easing: Easing.out(Easing.quad),
      extrapolateRight: "clamp",
    });
    const flashScale = interpolate(rawFrame, [0, Math.min(8, safeDuration)], [1.08, 1.0], {
      easing: Easing.out(Easing.cubic),
      extrapolateRight: "clamp",
    });
    scale *= flashScale;
  } else if (transition === "blur_dissolve") {
    const blurFrames = Math.min(10, safeDuration);
    opacity = interpolate(rawFrame, [0, blurFrames], [0, 1], {
      easing: Easing.out(Easing.quad),
      extrapolateRight: "clamp",
    });
    blurPx = interpolate(rawFrame, [0, blurFrames], [14, 0], {
      easing: Easing.out(Easing.cubic),
      extrapolateRight: "clamp",
    });
  } else if (transition === "wipe_left") {
    const wipePct = interpolate(rawFrame, [0, transitionFrames], [100, 0], {
      easing: Easing.out(Easing.cubic),
      extrapolateRight: "clamp",
    });
    clipPath = `inset(0 0 0 ${wipePct}%)`;
  } else if (transition === "glitch") {
    if (rawFrame < 7) {
      const glitchDecay = 1 - rawFrame / 7;
      translateX += (rawFrame % 2 === 0 ? 1 : -1) * 18 * glitchDecay;
      translateY += (rawFrame % 3 === 0 ? -8 : 6) * glitchDecay;
      scale *= 1.04;
      extraFilter = `contrast(${1 + 0.35 * glitchDecay}) saturate(${1 + 0.6 * glitchDecay})`;
    }
  } else if (transition === "whip_pan") {
    const whipFrames = Math.min(7, safeDuration);
    translateX += interpolate(rawFrame, [0, whipFrames], [1080, 0], {
      easing: Easing.out(Easing.cubic),
      extrapolateRight: "clamp",
    });
    if (rawFrame < whipFrames) {
      blurPx = Math.max(blurPx, (1 - rawFrame / whipFrames) * 14);
    }
  } else if (transition === "zoom_through") {
    const ztFrames = Math.min(8, safeDuration);
    opacity = interpolate(rawFrame, [0, ztFrames], [0, 1], {
      easing: Easing.out(Easing.quad),
      extrapolateRight: "clamp",
    });
    scale *= interpolate(rawFrame, [0, ztFrames], [0.82, 1.0], {
      easing: Easing.out(Easing.cubic),
      extrapolateRight: "clamp",
    });
    if (rawFrame < ztFrames) {
      blurPx = Math.max(blurPx, (1 - rawFrame / ztFrames) * 10);
    }
  } else if (transition === "push_left") {
    const pushFrames = Math.min(8, safeDuration);
    translateX += interpolate(rawFrame, [0, pushFrames], [1080, 0], {
      easing: Easing.out(Easing.cubic),
      extrapolateRight: "clamp",
    });
  }

  const exitFrames = Math.min(7, safeDuration);
  const exitStart = safeDuration - exitFrames;
  if (exitTransition && rawFrame >= exitStart) {
    if (exitTransition === "whip_pan") {
      translateX += interpolate(rawFrame, [exitStart, safeDuration], [0, -1080], {
        easing: Easing.in(Easing.cubic),
        extrapolateRight: "clamp",
      });
      blurPx = Math.max(
        blurPx,
        interpolate(rawFrame, [exitStart, safeDuration], [0, 14], {
          extrapolateRight: "clamp",
        }),
      );
    } else if (exitTransition === "zoom_through") {
      scale *= interpolate(rawFrame, [exitStart, safeDuration], [1.0, 1.38], {
        easing: Easing.in(Easing.cubic),
        extrapolateRight: "clamp",
      });
      opacity = Math.min(
        opacity,
        interpolate(rawFrame, [exitStart, safeDuration], [1, 0], {
          extrapolateRight: "clamp",
        }),
      );
      blurPx = Math.max(
        blurPx,
        interpolate(rawFrame, [exitStart, safeDuration], [0, 12], {
          extrapolateRight: "clamp",
        }),
      );
    } else if (exitTransition === "push_left") {
      translateX += interpolate(rawFrame, [exitStart, safeDuration], [0, -1080], {
        easing: Easing.in(Easing.cubic),
        extrapolateRight: "clamp",
      });
    }
  }

  if (cascadeRecede && rawFrame >= cascadeStartFrame) {
    const recedeDur = Math.min(10, Math.max(1, safeDuration - cascadeStartFrame));
    const recedeProgress = interpolate(
      rawFrame,
      [cascadeStartFrame, cascadeStartFrame + recedeDur],
      [0, 1],
      { easing: Easing.out(Easing.quad), extrapolateRight: "clamp" },
    );
    scale *= 1 - 0.08 * recedeProgress;
    blurPx = Math.max(blurPx, 2.4 * recedeProgress);
    const dim = (1 - 0.32 * recedeProgress).toFixed(2);
    extraFilter = [extraFilter, `brightness(${dim})`].filter(Boolean).join(" ");
  }

  if (isImpactScene && rawFrame < 10) {
    const impactScale = interpolate(rawFrame, [0, 3, 10], [1.0, 1.05, 1.0], {
      easing: Easing.out(Easing.quad),
      extrapolateRight: "clamp",
    });
    scale *= impactScale;
  }

  if (hookShake && rawFrame < 14) {
    const decay = interpolate(rawFrame, [0, 14], [1, 0], {
      extrapolateRight: "clamp",
    });
    translateX += Math.sin(rawFrame * 2.1) * 10 * decay;
    translateY += Math.cos(rawFrame * 2.7) * 6 * decay;
  }

  const combinedFilter = [
    blurPx > 0.1 ? `blur(${blurPx.toFixed(1)}px)` : "",
    extraFilter,
  ]
    .filter(Boolean)
    .join(" ");

  const isTransparentBg =
    transition === "fade" ||
    transition === "blur_dissolve" ||
    transition === "zoom_through" ||
    transition === "whip_pan" ||
    transition === "push_left";

  const perspectivePrefix =
    Math.abs(rotate3dX) > 0.01 || Math.abs(rotate3dY) > 0.01
      ? `perspective(1200px) rotateX(${rotate3dX.toFixed(2)}deg) rotateY(${rotate3dY.toFixed(2)}deg) `
      : "";

  const buildTransform = (s: number, tx: number, ty: number, rot: number) =>
    `${perspectivePrefix}scale(${s.toFixed(4)}) translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) rotate(${rot.toFixed(2)}deg)`;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: isTransparentBg ? "transparent" : "#000000",
        overflow: "hidden",
        clipPath,
      }}
    >
      <Img
        src={src}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          opacity,
          filter: combinedFilter || undefined,
          transform: buildTransform(scale, translateX, translateY, rotateDeg),
          transformOrigin: getTransformOrigin(focusPoint),
        }}
      />
      {flashOpacity > 0.01 && (
        <AbsoluteFill
          style={{
            backgroundColor: "#FFFFFF",
            opacity: flashOpacity,
            pointerEvents: "none",
          }}
        />
      )}
    </AbsoluteFill>
  );
};
