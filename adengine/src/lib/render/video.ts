import { spawn } from "node:child_process";

const FPS = 30;
// Few encoder threads keep peak memory low enough for small (1 GB) hosting plans.
const THREADS = process.env.FFMPEG_THREADS || "2";

function run(cmd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    p.on("error", reject);
    p.on("close", (code, signal) => {
      if (code === 0) return resolve(out);
      const why =
        signal === "SIGKILL"
          ? "was killed, most likely out of memory (video editing needs about 1 GB of RAM)"
          : `exited ${code ?? signal}`;
      reject(new Error(`${cmd} ${why}: ${err.slice(-1500)}`.trim()));
    });
  });
}

const ffmpeg = (args: string[]) => run(process.env.FFMPEG_PATH || "ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args]);

export async function probeDuration(file: string): Promise<number> {
  const out = await run(process.env.FFPROBE_PATH || "ffprobe", [
    "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", file,
  ]);
  return parseFloat(out.trim()) || 0;
}

/**
 * Code-made motion: a slow eased push-in (or lateral drift) over a still keyframe.
 * Used in demo mode and as the fallback when a Veo clip fails. The product stays pixel-exact.
 */
export async function codeMotionClip(opts: {
  imagePath: string;
  out: string;
  seconds: number;
  w: number;
  h: number;
  move: "pushin" | "drift";
}) {
  const N = Math.round(opts.seconds * FPS);
  // Ease-in-out progress p in [0,1]
  const p = `(0.5-0.5*cos(PI*on/${N}))`;
  const z = `1+0.08*${p}`;
  const x = opts.move === "drift" ? `(iw-iw/zoom)/2+(${p}-0.5)*iw*0.04` : `iw/2-(iw/zoom/2)`;
  const y = `ih/2-(ih/zoom/2)`;
  await ffmpeg([
    "-loop", "1", "-framerate", String(FPS), "-i", opts.imagePath,
    "-vf",
    `scale=${opts.w * 2}:${opts.h * 2}:force_original_aspect_ratio=increase,crop=${opts.w * 2}:${opts.h * 2},` +
      `zoompan=z='${z}':x='${x}':y='${y}':d=1:s=${opts.w}x${opts.h}:fps=${FPS},format=yuv420p`,
    "-frames:v", String(N), "-c:v", "libx264", "-preset", "veryfast", "-crf", "19", "-threads", THREADS, opts.out,
  ]);
}

/**
 * Assemble the ad: shots (each with its own transparent text layer that fades in and out),
 * cross-dissolves, an end card, a silent audio track, H.264 MP4 at w×h.
 */
export async function assemble(opts: {
  shots: { clip: string; seconds: number; overlayPng: string }[];
  endCardPng: string;
  endSeconds: number;
  w: number;
  h: number;
  out: string;
  /** Where to crop vertically when the clip is taller than the frame (0 = top, 1 = bottom). */
  focusY?: number;
}) {
  const { w, h } = opts;
  const fy = opts.focusY ?? 0.5;
  const XF = 0.4;
  const args: string[] = [];
  const filters: string[] = [];
  let idx = 0;
  const shotLabels: string[] = [];
  opts.shots.forEach((s, i) => {
    args.push("-i", s.clip);
    const vi = idx++;
    args.push("-loop", "1", "-framerate", String(FPS), "-t", String(s.seconds), "-i", s.overlayPng);
    const oi = idx++;
    const d = s.seconds;
    filters.push(
      `[${vi}:v]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h}:(iw-ow)/2:(ih-oh)*${fy},fps=${FPS},setsar=1,` +
        `trim=duration=${d},setpts=PTS-STARTPTS[b${i}]`,
      `[${oi}:v]format=rgba,fade=t=in:st=0.35:d=0.6:alpha=1,fade=t=out:st=${(d - 0.7).toFixed(2)}:d=0.5:alpha=1[t${i}]`,
      `[b${i}][t${i}]overlay=0:0:shortest=1,format=yuv420p[s${i}]`,
    );
    shotLabels.push(`s${i}`);
  });
  args.push("-loop", "1", "-framerate", String(FPS), "-t", String(opts.endSeconds), "-i", opts.endCardPng);
  const ei = idx++;
  filters.push(`[${ei}:v]scale=${w}:${h},fps=${FPS},setsar=1,format=yuv420p[se]`);
  shotLabels.push("se");

  const durations = [...opts.shots.map((s) => s.seconds), opts.endSeconds];
  let prev = shotLabels[0];
  let acc = durations[0];
  for (let i = 1; i < shotLabels.length; i++) {
    const label = i === shotLabels.length - 1 ? "vout" : `x${i}`;
    filters.push(`[${prev}][${shotLabels[i]}]xfade=transition=fade:duration=${XF}:offset=${(acc - XF).toFixed(3)}[${label}]`);
    acc = acc - XF + durations[i];
    prev = label;
  }
  const total = acc;
  args.push("-f", "lavfi", "-t", total.toFixed(3), "-i", "anullsrc=r=44100:cl=stereo");
  const ai = idx++;

  await ffmpeg([
    ...args,
    "-filter_complex_threads", "1", "-filter_complex", filters.join(";"),
    "-map", "[vout]", "-map", `${ai}:a`,
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-threads", THREADS, "-pix_fmt", "yuv420p", "-r", String(FPS),
    "-c:a", "aac", "-b:a", "128k", "-shortest", "-movflags", "+faststart",
    opts.out,
  ]);
  return total;
}

export async function posterFrame(video: string, out: string, atS = 1.6) {
  await ffmpeg(["-ss", String(atS), "-i", video, "-frames:v", "1", "-q:v", "3", out]);
}
