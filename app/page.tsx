"use client";
import { useEffect, useRef } from "react";
import Link from "next/link";

const VERT = `
attribute vec2 a_pos;
void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }
`;

const ADVECT_FRAG = `
precision highp float;
uniform sampler2D u_vel;
uniform sampler2D u_dye;
uniform vec2 u_res;
uniform float u_dt;
void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 vel = texture2D(u_vel, uv).xy;
  vec2 prev = uv - vel * u_dt;
  gl_FragColor = texture2D(u_dye, prev) * 0.985;
}
`;

const SPLAT_FRAG = `
precision highp float;
uniform sampler2D u_base;
uniform vec2 u_res;
uniform vec2 u_point;
uniform vec2 u_force;
uniform float u_radius;
uniform int u_mode;
void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  vec2 diff = uv - u_point;
  diff.x *= u_res.x / u_res.y;
  float d = exp(-dot(diff, diff) / u_radius);
  vec4 base = texture2D(u_base, uv);
  if (u_mode == 0) {
    gl_FragColor = base + vec4(u_force * d, 0.0, 0.0);
  } else {
    gl_FragColor = base + vec4(0.0, 0.0, 0.0, d);
  }
}
`;

const DISPLAY_FRAG = `
precision highp float;
uniform sampler2D u_fg;
uniform sampler2D u_dye;
uniform vec2 u_res;
uniform vec2 u_img;
void main() {
  vec2 uv = gl_FragCoord.xy / u_res;
  vec4 dye = texture2D(u_dye, uv);
  float alpha = clamp(dye.a, 0.0, 1.0);
  float fg_alpha = 1.0 - smoothstep(0.15, 0.75, alpha);

  float canvasAspect = u_res.x / u_res.y;
  float imgAspect = u_img.x / u_img.y;
  vec2 scale;
  if (canvasAspect > imgAspect) {
    scale = vec2(1.0, imgAspect / canvasAspect);
  } else {
    scale = vec2(canvasAspect / imgAspect, 1.0);
  }
  vec2 coverUV = (uv - 0.5) * scale + 0.5;

  gl_FragColor = texture2D(u_fg, coverUV) * fg_alpha;
}
`;

function makeShader(gl: WebGLRenderingContext, type: number, src: string) {
  const s = gl.createShader(type)!;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  return s;
}

function makeProgram(gl: WebGLRenderingContext, vert: string, frag: string) {
  const p = gl.createProgram()!;
  gl.attachShader(p, makeShader(gl, gl.VERTEX_SHADER, vert));
  gl.attachShader(p, makeShader(gl, gl.FRAGMENT_SHADER, frag));
  gl.linkProgram(p);
  return p;
}

function makeFBO(gl: WebGLRenderingContext, w: number, h: number) {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.FLOAT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fbo = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { tex, fbo };
}

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fgRef = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const gl = canvas.getContext("webgl", { alpha: true })!;
    const ext = gl.getExtension("OES_texture_float");
    if (!ext) return;
    gl.getExtension("OES_texture_float_linear");

    const W = canvas.width = window.innerWidth;
    const H = canvas.height = window.innerHeight;
    const SIM = 256;

    // Full-screen quad
    const quad = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, 1,1]), gl.STATIC_DRAW);

    function bindQuad(prog: WebGLProgram) {
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      const loc = gl.getAttribLocation(prog, "a_pos");
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    }

    const advectProg = makeProgram(gl, VERT, ADVECT_FRAG);
    const splatProg = makeProgram(gl, VERT, SPLAT_FRAG);
    const displayProg = makeProgram(gl, VERT, DISPLAY_FRAG);

    let vel0 = makeFBO(gl, SIM, SIM);
    let vel1 = makeFBO(gl, SIM, SIM);
    let dye0 = makeFBO(gl, SIM, SIM);
    let dye1 = makeFBO(gl, SIM, SIM);

    // Load foreground texture
    const fgTex = gl.createTexture()!;
    let imgW = 1, imgH = 1;
    const img = new Image();
    img.src = "/posterised_fg.png";
    img.onload = () => {
      imgW = img.naturalWidth;
      imgH = img.naturalHeight;
      gl.bindTexture(gl.TEXTURE_2D, fgTex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    };

    function setTex(prog: WebGLProgram, name: string, unit: number, tex: WebGLTexture) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(gl.getUniformLocation(prog, name), unit);
    }

    function advect(src: typeof vel0, dst: typeof vel1, velSrc: typeof vel0, dt: number) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
      gl.viewport(0, 0, SIM, SIM);
      gl.useProgram(advectProg);
      bindQuad(advectProg);
      setTex(advectProg, "u_vel", 0, velSrc.tex);
      setTex(advectProg, "u_dye", 1, src.tex);
      gl.uniform2f(gl.getUniformLocation(advectProg, "u_res"), SIM, SIM);
      gl.uniform1f(gl.getUniformLocation(advectProg, "u_dt"), dt);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    function splat(src: typeof vel0, dst: typeof vel1, px: number, py: number, fx: number, fy: number, radius: number, mode: number) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
      gl.viewport(0, 0, SIM, SIM);
      gl.useProgram(splatProg);
      bindQuad(splatProg);
      setTex(splatProg, "u_base", 0, src.tex);
      gl.uniform2f(gl.getUniformLocation(splatProg, "u_res"), SIM, SIM);
      gl.uniform2f(gl.getUniformLocation(splatProg, "u_point"), px, py);
      gl.uniform2f(gl.getUniformLocation(splatProg, "u_force"), fx, fy);
      gl.uniform1f(gl.getUniformLocation(splatProg, "u_radius"), radius);
      gl.uniform1i(gl.getUniformLocation(splatProg, "u_mode"), mode);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    let lastX = -1, lastY = -1, lastTime = 0;
    let mouseX = 0.5, mouseY = 0.5;

    const onMove = (e: MouseEvent) => {
      const nx = e.clientX / W;
      const ny = 1 - e.clientY / H;
      const now = performance.now();
      const dt = Math.max((now - lastTime) / 1000, 0.016);
      const vx = lastX < 0 ? 0 : (nx - lastX) / dt * 0.3;
      const vy = lastY < 0 ? 0 : (ny - lastY) / dt * 0.3;
      lastX = nx; lastY = ny; lastTime = now;
      mouseX = nx; mouseY = ny;

      // Velocity splat
      splat(vel0, vel1, nx, ny, vx, vy, 0.0008, 0);
      [vel0, vel1] = [vel1, vel0];

      // Dye splat (reveals bg)
      splat(dye0, dye1, nx, ny, 0, 0, 0.0015, 1);
      [dye0, dye1] = [dye1, dye0];
    };
    window.addEventListener("mousemove", onMove);

    let raf: number;
    function render() {
      raf = requestAnimationFrame(render);
      const dt = 20.0;

      // Advect velocity
      advect(vel0, vel1, vel0, dt);
      [vel0, vel1] = [vel1, vel0];

      // Advect dye
      advect(dye0, dye1, vel0, dt);
      [dye0, dye1] = [dye1, dye0];

      // Render to screen
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(displayProg);
      bindQuad(displayProg);
      setTex(displayProg, "u_fg", 0, fgTex);
      setTex(displayProg, "u_dye", 1, dye0.tex);
      gl.uniform2f(gl.getUniformLocation(displayProg, "u_res"), W, H);
      gl.uniform2f(gl.getUniformLocation(displayProg, "u_img"), imgW, imgH);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    render();

    return () => {
      window.removeEventListener("mousemove", onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <main style={{ position: "relative", width: "100vw", height: "100vh", overflow: "hidden", cursor: "none" }}>
      {/* Background layer */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage: "url('/clear_bg.png')",
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      />

      {/* WebGL fluid canvas — fg image masked by liquid dye field */}
      <canvas
        ref={canvasRef}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          pointerEvents: "none",
        }}
      />

      {/* UI overlay */}
      {/* <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 48,
          padding: 32,
          zIndex: 10,
        }}
      >
        <div style={{ textAlign: "center" }}>
          <h1 style={{ color: "white", fontSize: 40, fontWeight: 700, marginBottom: 12, textShadow: "0 2px 20px rgba(0,0,0,0.8)" }}>
            Remotion Effect Studio
          </h1>
          <p style={{ color: "rgba(255,255,255,0.7)", fontSize: 17, textShadow: "0 1px 8px rgba(0,0,0,0.6)" }}>
            Upload media, apply cinematic effects, and export as MP4.
          </p>
        </div>

        <div style={{ display: "flex", gap: 24, flexWrap: "wrap", justifyContent: "center" }}>
          <Link href="/image" style={cardStyle}>
            <span style={{ fontSize: 56 }}>🖼️</span>
            <span style={{ color: "white", fontSize: 22, fontWeight: 700, marginTop: 12 }}>
              Image Editor
            </span>
            <span style={{ color: "rgba(255,255,255,0.6)", fontSize: 14, textAlign: "center", marginTop: 6, maxWidth: 200 }}>
              Animate a still image with zoom, Ken Burns, tints, and more — export as video
            </span>
          </Link>

          <Link href="/video" style={cardStyle}>
            <span style={{ fontSize: 56 }}>🎬</span>
            <span style={{ color: "white", fontSize: 22, fontWeight: 700, marginTop: 12 }}>
              Video Editor
            </span>
            <span style={{ color: "rgba(255,255,255,0.6)", fontSize: 14, textAlign: "center", marginTop: 6, maxWidth: 200 }}>
              Add effects to your video clips — fade, blur intro, grayscale, vignette, and more
            </span>
          </Link>
        </div>
      </div> */}
    </main>
  );
}

const cardStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  justifyContent: "flex-start",
  padding: "36px 32px",
  backgroundColor: "rgba(10,10,20,0.55)",
  backdropFilter: "blur(12px)",
  borderRadius: 20,
  border: "1px solid rgba(255,255,255,0.12)",
  cursor: "none",
  textDecoration: "none",
  width: 260,
  transition: "border-color 0.2s, background-color 0.2s",
};