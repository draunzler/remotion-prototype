"use client";

import { Player } from "@remotion/player";
import { useCallback, useRef, useState } from "react";
import { ImageWithEffects, type ImageEffect } from "../../remotion/ImageWithEffects";

const EFFECTS_META: { key: keyof ImageEffect; label: string; description: string }[] = [
  { key: "fade", label: "Fade In / Out", description: "Smooth fade at start and end" },
  { key: "zoom", label: "Slow Zoom", description: "Gradual zoom-in over the clip" },
  { key: "kenBurns", label: "Ken Burns", description: "Pan & zoom documentary effect" },
  { key: "blur", label: "Blur Intro", description: "Comes into focus from blur" },
  { key: "grayscale", label: "Grayscale", description: "Black & white look" },
  { key: "vignette", label: "Vignette", description: "Dark edges around the frame" },
];

const DURATION_OPTIONS = [
  { label: "3 sec", frames: 90 },
  { label: "5 sec", frames: 150 },
  { label: "8 sec", frames: 240 },
  { label: "10 sec", frames: 300 },
  { label: "15 sec", frames: 450 },
];

export default function ImageEditorPage() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [effects, setEffects] = useState<ImageEffect>({
    fade: true,
    zoom: false,
    kenBurns: false,
    blur: false,
    grayscale: false,
    vignette: true,
    tint: null,
    textOverlay: null,
  });

  const [tintEnabled, setTintEnabled] = useState(false);
  const [tintColor, setTintColor] = useState("#6600ff");
  const [tintOpacity, setTintOpacity] = useState(0.25);

  const [textEnabled, setTextEnabled] = useState(false);
  const [textValue, setTextValue] = useState("My Image");
  const [textPosition, setTextPosition] = useState<"top" | "center" | "bottom">("bottom");

  const [durationInFrames, setDurationInFrames] = useState(150);
  const fps = 30;

  const [rendering, setRendering] = useState(false);
  const [renderedUrl, setRenderedUrl] = useState<string | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);

  const computedEffects: ImageEffect = {
    ...effects,
    tint: tintEnabled ? { color: tintColor, opacity: tintOpacity } : null,
    textOverlay: textEnabled ? { text: textValue, position: textPosition } : null,
  };

  const handleFile = useCallback(async (file: File) => {
    setUploading(true);
    setUploadError(null);
    setUploadedUrl(null);
    setRenderedUrl(null);
    const form = new FormData();
    form.append("image", file);
    try {
      const res = await fetch("/api/upload-image", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setUploadedUrl(data.url as string);
    } catch (e) {
      setUploadError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const file = e.dataTransfer.files[0];
      if (file) handleFile(file);
    },
    [handleFile]
  );

  const handleRender = async () => {
    if (!uploadedUrl) return;
    setRendering(true);
    setRenderError(null);
    setRenderedUrl(null);
    try {
      const res = await fetch("/api/render-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ src: uploadedUrl, effects: computedEffects, durationInFrames, fps }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setRenderedUrl(data.url);
    } catch (e) {
      setRenderError(e instanceof Error ? e.message : "Render failed");
    } finally {
      setRendering(false);
    }
  };

  const toggleBoolEffect = (key: keyof ImageEffect) => {
    // kenBurns and zoom are mutually exclusive
    if (key === "kenBurns" && !effects.kenBurns) {
      setEffects((prev) => ({ ...prev, kenBurns: true, zoom: false }));
    } else if (key === "zoom" && !effects.zoom) {
      setEffects((prev) => ({ ...prev, zoom: true, kenBurns: false }));
    } else {
      setEffects((prev) => ({ ...prev, [key]: !prev[key as keyof typeof prev] }));
    }
  };

  return (
    <main style={styles.main}>
      <h1 style={styles.title}>Image Effect Editor</h1>
      <p style={styles.subtitle}>
        Upload an image, apply cinematic effects, and export as an MP4 video clip.
      </p>

      {/* Upload zone */}
      <div
        style={{
          ...styles.dropzone,
          borderColor: uploading ? "#555" : uploadedUrl ? "#00c853" : "#444",
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          style={{ display: "none" }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
          }}
        />
        {uploading ? (
          <span style={styles.dropzoneText}>Uploading…</span>
        ) : uploadedUrl ? (
          <span style={{ ...styles.dropzoneText, color: "#00c853" }}>
            ✓ Image uploaded — click to replace
          </span>
        ) : (
          <>
            <span style={styles.dropzoneIcon}>🖼️</span>
            <span style={styles.dropzoneText}>Drag & drop an image or click to browse</span>
            <span style={styles.dropzoneHint}>JPEG, PNG, WebP, GIF, AVIF</span>
          </>
        )}
      </div>

      {uploadError && <p style={styles.error}>{uploadError}</p>}

      {uploadedUrl && (
        <div style={styles.workspace}>
          {/* Preview column */}
          <div style={styles.previewCol}>
            <h2 style={styles.sectionTitle}>Preview</h2>
            <Player
              component={ImageWithEffects}
              inputProps={{ src: uploadedUrl, effects: computedEffects }}
              durationInFrames={durationInFrames}
              compositionWidth={1280}
              compositionHeight={720}
              fps={fps}
              style={{ width: "100%", borderRadius: 8, overflow: "hidden" }}
              controls
            />

            {/* Duration selector */}
            <div style={{ marginTop: 16, display: "flex", gap: 8, flexWrap: "wrap" }}>
              {DURATION_OPTIONS.map((opt) => (
                <button
                  key={opt.frames}
                  onClick={() => setDurationInFrames(opt.frames)}
                  style={{
                    ...styles.durationBtn,
                    backgroundColor: durationInFrames === opt.frames ? "#7c3aed" : "#16161f",
                    color: durationInFrames === opt.frames ? "white" : "#888",
                    border: `1px solid ${durationInFrames === opt.frames ? "#7c3aed" : "#333"}`,
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              style={{
                ...styles.renderBtn,
                opacity: rendering ? 0.6 : 1,
                cursor: rendering ? "not-allowed" : "pointer",
              }}
              onClick={handleRender}
              disabled={rendering}
            >
              {rendering ? "Rendering… (this may take a minute)" : "⬇ Render & Export MP4"}
            </button>

            {renderError && <p style={styles.error}>{renderError}</p>}
            {renderedUrl && (
              <a href={renderedUrl} download style={styles.downloadLink}>
                ✓ Download rendered video
              </a>
            )}
          </div>

          {/* Effects column */}
          <div style={styles.effectsCol}>
            <h2 style={styles.sectionTitle}>Effects</h2>

            {EFFECTS_META.map(({ key, label, description }) => (
              <label key={key} style={styles.effectRow}>
                <input
                  type="checkbox"
                  checked={!!effects[key as keyof typeof effects]}
                  onChange={() => toggleBoolEffect(key)}
                  style={{ width: 18, height: 18, accentColor: "#7c3aed", cursor: "pointer" }}
                />
                <div>
                  <div style={styles.effectLabel}>{label}</div>
                  <div style={styles.effectDesc}>{description}</div>
                </div>
              </label>
            ))}

            {/* Color tint */}
            <label style={styles.effectRow}>
              <input
                type="checkbox"
                checked={tintEnabled}
                onChange={() => setTintEnabled((v) => !v)}
                style={{ width: 18, height: 18, accentColor: "#7c3aed", cursor: "pointer" }}
              />
              <div style={{ flex: 1 }}>
                <div style={styles.effectLabel}>Color Tint</div>
                <div style={styles.effectDesc}>Overlay a colour blend</div>
                {tintEnabled && (
                  <div style={{ display: "flex", gap: 12, marginTop: 8, alignItems: "center" }}>
                    <input
                      type="color"
                      value={tintColor}
                      onChange={(e) => setTintColor(e.target.value)}
                      style={{ width: 36, height: 36, border: "none", cursor: "pointer", borderRadius: 4 }}
                    />
                    <div style={{ flex: 1 }}>
                      <div style={styles.effectDesc}>Opacity: {Math.round(tintOpacity * 100)}%</div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={tintOpacity}
                        onChange={(e) => setTintOpacity(Number(e.target.value))}
                        style={{ width: "100%", accentColor: "#7c3aed" }}
                      />
                    </div>
                  </div>
                )}
              </div>
            </label>

            {/* Text overlay */}
            <label style={styles.effectRow}>
              <input
                type="checkbox"
                checked={textEnabled}
                onChange={() => setTextEnabled((v) => !v)}
                style={{ width: 18, height: 18, accentColor: "#7c3aed", cursor: "pointer" }}
              />
              <div style={{ flex: 1 }}>
                <div style={styles.effectLabel}>Text Overlay</div>
                <div style={styles.effectDesc}>Display text on the image</div>
                {textEnabled && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 8 }}>
                    <input
                      type="text"
                      value={textValue}
                      onChange={(e) => setTextValue(e.target.value)}
                      placeholder="Enter text…"
                      style={styles.textInput}
                    />
                    <select
                      value={textPosition}
                      onChange={(e) => setTextPosition(e.target.value as "top" | "center" | "bottom")}
                      style={styles.textInput}
                    >
                      <option value="top">Top</option>
                      <option value="center">Center</option>
                      <option value="bottom">Bottom</option>
                    </select>
                  </div>
                )}
              </div>
            </label>
          </div>
        </div>
      )}
    </main>
  );
}

const styles = {
  main: {
    minHeight: "100vh",
    backgroundColor: "#0a0a0f",
    padding: "40px 24px",
    boxSizing: "border-box" as const,
    maxWidth: 1400,
    margin: "0 auto",
    fontFamily: "sans-serif",
  },
  title: {
    color: "white",
    fontSize: 32,
    fontWeight: 700,
    marginBottom: 8,
    textAlign: "center" as const,
  },
  subtitle: {
    color: "#888",
    fontSize: 15,
    textAlign: "center" as const,
    marginBottom: 32,
  },
  dropzone: {
    border: "2px dashed",
    borderRadius: 16,
    padding: "48px 24px",
    display: "flex",
    flexDirection: "column" as const,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    cursor: "pointer",
    transition: "border-color 0.2s",
    marginBottom: 24,
  },
  dropzoneIcon: { fontSize: 48 },
  dropzoneText: { color: "#ccc", fontSize: 18 },
  dropzoneHint: { color: "#555", fontSize: 13 },
  workspace: {
    display: "flex",
    gap: 32,
    alignItems: "flex-start",
    flexWrap: "wrap" as const,
  },
  previewCol: { flex: "2 1 480px" },
  effectsCol: {
    flex: "1 1 280px",
    backgroundColor: "#16161f",
    borderRadius: 16,
    padding: 24,
    display: "flex",
    flexDirection: "column" as const,
    gap: 4,
  },
  sectionTitle: { color: "white", fontSize: 18, fontWeight: 600, marginBottom: 16 },
  effectRow: {
    display: "flex",
    gap: 12,
    alignItems: "flex-start",
    padding: "12px 0",
    borderBottom: "1px solid #22222e",
    cursor: "pointer",
  },
  effectLabel: { color: "#e0e0e0", fontSize: 14, fontWeight: 600 },
  effectDesc: { color: "#888", fontSize: 12, marginTop: 2 },
  textInput: {
    backgroundColor: "#0a0a0f",
    color: "white",
    border: "1px solid #333",
    borderRadius: 6,
    padding: "6px 10px",
    fontSize: 14,
    width: "100%",
    boxSizing: "border-box" as const,
  },
  durationBtn: {
    padding: "6px 14px",
    borderRadius: 8,
    fontSize: 13,
    cursor: "pointer",
    fontWeight: 600,
  },
  renderBtn: {
    marginTop: 16,
    width: "100%",
    padding: "14px 0",
    backgroundColor: "#7c3aed",
    color: "white",
    border: "none",
    borderRadius: 10,
    fontSize: 16,
    fontWeight: 600,
    cursor: "pointer",
  },
  downloadLink: {
    display: "block",
    marginTop: 12,
    textAlign: "center" as const,
    color: "#00c853",
    fontWeight: 600,
    fontSize: 16,
    textDecoration: "none",
  },
  error: { color: "#ff5252", marginTop: 8, fontSize: 14 },
};
