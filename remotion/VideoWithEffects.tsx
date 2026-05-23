import {
  AbsoluteFill,
  Video,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
  staticFile,
} from "remotion";

export type Effect = {
  fade?: boolean;
  zoom?: boolean;
  tint?: { color: string; opacity: number } | null;
  textOverlay?: { text: string; position: "top" | "center" | "bottom" } | null;
  blur?: boolean;
  grayscale?: boolean;
  vignette?: boolean;
};

export type VideoWithEffectsProps = {
  src: string;
  effects: Effect;
};

export const VideoWithEffects: React.FC<VideoWithEffectsProps> = ({
  src,
  effects,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();

  const fadeOpacity =
    effects.fade
      ? interpolate(
          frame,
          [0, fps, durationInFrames - fps, durationInFrames],
          [0, 1, 1, 0],
          { extrapolateLeft: "clamp", extrapolateRight: "clamp" }
        )
      : 1;

  const zoomScale =
    effects.zoom
      ? interpolate(frame, [0, durationInFrames], [1, 1.15], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        })
      : 1;

  const blurAmount =
    effects.blur
      ? interpolate(frame, [0, fps * 0.5], [12, 0], {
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

  const textPositionMap = {
    top: "10%",
    center: "50%",
    bottom: "85%",
  };

  return (
    <AbsoluteFill style={{ background: "black", opacity: fadeOpacity }}>
      {/* Main video */}
      <AbsoluteFill
        style={{
          transform: `scale(${zoomScale})`,
          transformOrigin: "center center",
          filter: cssFilters || undefined,
        }}
      >
        <Video src={src} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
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
              "radial-gradient(ellipse at center, transparent 50%, rgba(0,0,0,0.7) 100%)",
            pointerEvents: "none",
          }}
        />
      )}

      {/* Text overlay */}
      {effects.textOverlay && (
        <AbsoluteFill
          style={{
            justifyContent: "flex-start",
            alignItems: "center",
            paddingTop: textPositionMap[effects.textOverlay.position],
          }}
        >
          <div
            style={{
              color: "white",
              fontSize: 64,
              fontWeight: "bold",
              fontFamily: "sans-serif",
              textShadow: "0 2px 16px rgba(0,0,0,0.8)",
              textAlign: "center",
              padding: "0 40px",
              opacity: interpolate(frame, [fps * 0.5, fps], [0, 1], {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              }),
            }}
          >
            {effects.textOverlay.text}
          </div>
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
