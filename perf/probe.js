// Folio latency probe: records a pointer-to-paint trace for `cargo run -p folio-perf`.
//
// The probe runs inside the webview under test, at 3840x2160. It generates the
// fixed scenario, drains it on animation frames, and emits `folio.perf.trace/1`.
// It measures the shell, never the app: no app code is imported here.
//
// Query parameters: samples, frames, seed, hz, stroke, autoplay, os, machine,
// cpu, shell, version. See docs/perf.md for the reference values.

(() => {
  const params = new URLSearchParams(location.search);
  const number = (name, fallback) => {
    const value = Number(params.get(name));
    return Number.isFinite(value) && value > 0 ? value : fallback;
  };

  const WIDTH = 3840;
  const HEIGHT = 2160;
  const SAMPLES = Math.floor(number("samples", 2000));
  const FRAMES = Math.floor(number("frames", 900));
  const SEED = Math.floor(number("seed", 20261213));
  const HZ = number("hz", 60);
  const STROKE = number("stroke", 4);
  const AUTOPLAY = params.get("autoplay") !== "0";

  const HOST = {
    os: params.get("os") || "unknown",
    machine: params.get("machine") || "unknown",
    cpu: params.get("cpu") || "unknown",
    shell: params.get("shell") || "unknown",
    app_version: params.get("version") || "unknown",
  };

  const canvas = document.getElementById("ink");
  const status = document.getElementById("status");
  const out = document.getElementById("out");
  const copy = document.getElementById("copy");

  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = STROKE;
  ctx.strokeStyle = "#111";

  // Deterministic scenario: a wide diagonal scribble across the 4K page.
  let state = SEED >>> 0;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };

  const points = [];
  for (let index = 0; index < SAMPLES; index += 1) {
    const t = index / (SAMPLES - 1);
    points.push({
      x: 40 + t * (WIDTH - 80),
      y: HEIGHT / 2 + Math.sin(t * Math.PI * 12) * HEIGHT * 0.3 + (random() - 0.5) * 6,
    });
  }

  const trace = {
    schema: "folio.perf.trace/1",
    started_at: new Date().toISOString(),
    host: Object.assign({}, HOST, { synthetic: false }),
    display: {
      width: WIDTH,
      height: HEIGHT,
      device_pixel_ratio: devicePixelRatio,
      refresh_hz: HZ,
    },
    scenario: {
      name: "diagonal-scribble-4k",
      seed: SEED,
      samples: SAMPLES,
      stroke_width_px: STROKE,
    },
    frames: { painted: 0, expected: 0 },
    samples: [],
  };

  let emitted = 0;
  let frames = 0;
  let firstUs = 0;
  let lastUs = 0;
  let budget = 0;
  let previous = null;
  let running = false;

  const perFrame = SAMPLES / FRAMES;

  const finish = () => {
    running = false;
    const frameUs = 1e6 / HZ;
    trace.frames.painted = Math.max(frames - 1, 0);
    trace.frames.expected = Math.max(Math.round((lastUs - firstUs) / frameUs), 1);
    const json = JSON.stringify(trace);
    window.__folioPerfTrace = trace;
    window.__folioPerfJson = json;
    status.textContent = `done: ${trace.samples.length} samples, ${trace.frames.painted}/${trace.frames.expected} frames`;
    out.textContent = json;
    out.style.display = "block";
    copy.hidden = false;
    console.log(json);
  };

  const frame = (ts) => {
    if (!running) return;
    const nowUs = Math.round(ts * 1000);

    if (firstUs === 0) {
      firstUs = nowUs;
      lastUs = nowUs;
      frames = 1;
      requestAnimationFrame(frame);
      return;
    }

    const intervalUs = nowUs - lastUs;
    budget += perFrame;
    const count = Math.min(Math.floor(budget), SAMPLES - emitted);
    budget -= count;

    const batch = [];
    for (let index = 0; index < count; index += 1) {
      const point = points[emitted + index];
      const offset = count === 1 ? intervalUs : Math.round((intervalUs * (index + 1)) / count);
      trace.samples.push({
        index: emitted + index,
        input_us: Math.max(lastUs + offset, firstUs),
        draw_us: nowUs,
      });
      batch.push(point);
    }
    emitted += count;

    if (batch.length > 0) {
      ctx.beginPath();
      const start = previous || batch[0];
      ctx.moveTo(start.x, start.y);
      for (const point of batch) {
        ctx.lineTo(point.x, point.y);
      }
      ctx.stroke();
      previous = batch[batch.length - 1];
    }

    frames += 1;
    lastUs = nowUs;

    if (emitted >= SAMPLES && frames >= FRAMES) {
      finish();
      return;
    }

    requestAnimationFrame(frame);
  };

  const start = () => {
    if (running) return;
    running = true;
    emitted = 0;
    frames = 0;
    firstUs = 0;
    lastUs = 0;
    budget = 0;
    previous = null;
    trace.samples = [];
    trace.started_at = new Date().toISOString();
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    out.style.display = "none";
    copy.hidden = true;
    status.textContent = "running";
    requestAnimationFrame(frame);
  };

  copy.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(window.__folioPerfJson || "");
      status.textContent = "trace copied to the clipboard";
    } catch (error) {
      status.textContent = `clipboard refused, copy the JSON panel instead (${error.message})`;
    }
  });

  window.__folioPerf = { start, finish, trace };

  if (AUTOPLAY) {
    requestAnimationFrame(start);
  } else {
    status.textContent = "ready: call __folioPerf.start()";
  }
})();
