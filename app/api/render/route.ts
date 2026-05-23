import { NextRequest, NextResponse } from "next/server";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { mkdir } from "fs/promises";
import { join } from "path";
import type { Effect } from "../../../remotion/VideoWithEffects";

export const dynamic = "force-dynamic";
export const maxDuration = 300; // allow up to 5 min for rendering

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      src,
      effects,
      durationInFrames = 150,
      fps = 30,
    }: {
      src: string;
      effects: Effect;
      durationInFrames?: number;
      fps?: number;
    } = body;

    if (!src) {
      return NextResponse.json({ error: "src is required" }, { status: 400 });
    }

    // Build an absolute URL for the uploaded video
    const host = req.headers.get("host") ?? "localhost:3000";
    const protocol = req.headers.get("x-forwarded-proto") ?? "http";
    const absoluteSrc = src.startsWith("http") ? src : `${protocol}://${host}${src}`;

    // Bundle the Remotion entry point
    const entryPoint = join(process.cwd(), "remotion", "index.ts");
    const bundleLocation = await bundle({
      entryPoint,
      webpackOverride: (config) => config,
    });

    // Select & configure the composition
    const composition = await selectComposition({
      serveUrl: bundleLocation,
      id: "VideoWithEffects",
      inputProps: { src: absoluteSrc, effects },
    });

    // Override timing from request
    composition.durationInFrames = durationInFrames;
    composition.fps = fps;

    // Output directory
    const outputDir = join(process.cwd(), "public", "rendered");
    await mkdir(outputDir, { recursive: true });

    const outFilename = `render-${Date.now()}.mp4`;
    const outputLocation = join(outputDir, outFilename);

    await renderMedia({
      composition,
      serveUrl: bundleLocation,
      codec: "h264",
      outputLocation,
      inputProps: { src: absoluteSrc, effects },
      // Render frames sequentially — prevents seek-order issues with video sources
      concurrency: 1,
      // Use jpeg frames during render pass for speed/reliability
      imageFormat: "jpeg",
    });

    return NextResponse.json({ url: `/rendered/${outFilename}` });
  } catch (err) {
    console.error(err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Render failed" },
      { status: 500 }
    );
  }
}
