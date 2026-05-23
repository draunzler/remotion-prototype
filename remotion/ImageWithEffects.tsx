import {
  AbsoluteFill,
  Img,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
  staticFile,
} from "remotion";

export type ImageEffect = {
  fade?: boolean;
  zoom?: boolean;
  tint?: { color: string; opacity: number } | null;
  textOverlay?: { text: string; position: "top" | "center" | "bottom" } | null;
  blur?: boolean;
  grayscale?: boolean;
  vignette?: boolean;
  kenBurns?: boolean; // slow pan + zoom
};

export type ImageWithEffectsProps = {
  src: string;
  effects: ImageEffect;
};

export const ImageWithEffects: React.FC<ImageWithEffectsProps> = ({
  src,
  effects,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();

  const fadeOpacity = effects.fade
    ? interpolate(
        frame,
        [0, fps, durationInFrames - fps, durationInFrames],
        [0, 1, 1, 0],
        { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
      )
    : 1;

  const zoomScale = effects.zoom
    ? interpolate(frame, [0, durationInFrames], [1, 1.18], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      })
    : 1;

  // Ken Burns: pan from top-left toward bottom-right while zooming
  const kbScale = effects.kenBurns
    ? interpolate(frame, [0, durationInFrames], [1.15, 1.35], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      })
    : null;

  const kbTranslateX = effects.kenBurns
    ? interpolate(frame, [0, durationInFrames], [-3, 3], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      })
    : 0;

  const kbTranslateY = effects.kenBurns
    ? interpolate(frame, [0, durationInFrames], [-2, 2], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      })
    : 0;

  const blurAmount = effects.blur
    ? interpolate(frame, [0, Math.min(fps * 0.75, durationInFrames)], [14, 0], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      })
    : 0;

  const cssFilters = [
    effects.grayscale ? "grayscale(1)" : null,
    blurAmount > 0 ? `blur(${blurAmount}px)` : null,
  ]
    .filter(Boolean)
    .join(" ");

  const activeScale = kbScale ?? zoomScale;
  const transform = `scale(${activeScale}) translate(${kbTranslateX}%, ${kbTranslateY}%)`;

  const textPositionMap: Record<string, string> = {
    top: "8%",
    center: "50%",
    bottom: "85%",
  };

  return (
    <AbsoluteFill style={{ background: "black", opacity: fadeOpacity }}>
      {/* Main image */}
      <AbsoluteFill
        style={{
          transform,
          transformOrigin: "center center",
          filter: cssFilters || undefined,
        }}
      >
        <Img
          src={src}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      </AbsoluteFill>

      {/* Color tint overlay */}
      {effects.tint && (
        <AbsoluteFill
          style={{
            backgroundColor: effects.tint.color,
            opacity: effects.tint.opacity,
            mixBlendMode: "multiply",
          }}
        />
      )}

      {/* Vignette */}
      {effects.vignette && (
        <AbsoluteFill
          style={{
            background:
              "radial-gradient(ellipse at center, transparent 50%, rgba(0,0,0,0.75) 100%)",
            pointerEvents: "none",
          }}
        />
      )}

      {/* Text overlay */}
      {effects.textOverlay && (
        <AbsoluteFill
          style={{
            pointerEvents: "none",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "flex-start",
            paddingTop: textPositionMap[effects.textOverlay.position],
          }}
        >
          <span
            style={{
              color: "white",
              fontSize: 64,
              fontWeight: "bold",
              fontFamily: "sans-serif",
              textShadow: "0 2px 12px rgba(0,0,0,0.8)",
              textAlign: "center",
              maxWidth: "80%",
            }}
          >
            {effects.textOverlay.text}
          </span>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
