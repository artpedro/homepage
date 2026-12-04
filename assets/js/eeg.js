// Synthetic EEG for the thin traces that separate sections.
// Each trace is built like a real recording: a 1/f background, an alpha
// rhythm (~10 Hz) that waxes and wanes in spindles, and a little beta.
// Time runs at a fixed paper speed, so the signal keeps the same look at any
// screen width. Each trace has its own seed, so no two dividers repeat, and
// the same seed gives the same trace on every visit.
(function () {
  const traces = Array.from(document.querySelectorAll(".signal-trace"));
  if (!traces.length) return;

  const SVG_NS = "http://www.w3.org/2000/svg";
  const PX_PER_SECOND = 120; // like 30 mm/s chart paper on a typical screen
  const SAMPLES_PER_PX = 1.5;

  // Small deterministic random generator (mulberry32).
  const random = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const TAU = Math.PI * 2;

  const synthesize = (seconds, count, seed) => {
    const r = random(seed);

    // 1/f background: many sinusoids with random phases, amplitude ~ 1/f,
    // with the slowest waves softened so the trace keeps a steady baseline.
    const background = [];
    for (let f = 0.7; f <= 40; f += 0.29 + r() * 0.12) {
      const highPass = 1 - Math.exp(-Math.pow(f / 3, 2));
      background.push({ f, a: highPass / Math.pow(f, 0.95), phase: r() * TAU });
    }

    // Alpha rhythm: a narrow band around one peak frequency.
    const alphaPeak = 9.2 + r() * 1.6;
    const alpha = [];
    for (let k = -3; k <= 3; k += 1) {
      alpha.push({ f: alphaPeak + k * 0.18, a: 0.11 * Math.exp(-(k * k) / 5), phase: r() * TAU });
    }
    const alphaStrength = 0.7 + r() * 0.8;

    // Spindle envelope: alpha comes and goes every couple of seconds.
    const envRate = 0.28 + r() * 0.22;
    const envPhase = r() * TAU;
    const envRate2 = 0.11 + r() * 0.08;
    const envPhase2 = r() * TAU;

    // A touch of beta.
    const beta = [];
    for (let i = 0; i < 6; i += 1) beta.push({ f: 16 + r() * 10, a: 0.012, phase: r() * TAU });

    const values = new Float64Array(count);
    for (let i = 0; i < count; i += 1) {
      const t = (i / (count - 1)) * seconds;
      let v = 0;
      for (const c of background) v += c.a * Math.sin(TAU * c.f * t + c.phase);

      const e1 = Math.max(0, Math.sin(TAU * envRate * t + envPhase));
      const e2 = 0.5 + 0.5 * Math.sin(TAU * envRate2 * t + envPhase2);
      const envelope = 0.18 + 0.82 * Math.pow(e1, 1.6) * (0.55 + 0.45 * e2);
      let a = 0;
      for (const c of alpha) a += c.a * Math.sin(TAU * c.f * t + c.phase);
      v += a * envelope * alphaStrength * 5.5;

      for (const c of beta) v += c.a * Math.sin(TAU * c.f * t + c.phase);
      values[i] = v;
    }

    // Remove slow drift so the trace sits on its baseline.
    const window = Math.max(3, Math.round(count / seconds) * 2);
    const detrended = new Float64Array(count);
    let sum = 0;
    const prefix = new Float64Array(count + 1);
    for (let i = 0; i < count; i += 1) {
      sum += values[i];
      prefix[i + 1] = sum;
    }
    for (let i = 0; i < count; i += 1) {
      const lo = Math.max(0, i - window);
      const hi = Math.min(count, i + window + 1);
      detrended[i] = values[i] - (prefix[hi] - prefix[lo]) / (hi - lo);
    }
    return detrended;
  };

  const render = (svg, index) => {
    const width = svg.getBoundingClientRect().width;
    if (!width) return;
    const height = svg.classList.contains("signal-compact") ? 22 : 42;
    if (svg.dataset.renderedWidth === String(Math.round(width))) return;
    svg.dataset.renderedWidth = String(Math.round(width));

    const count = Math.max(64, Math.round(width * SAMPLES_PER_PX));
    const seconds = width / PX_PER_SECOND;
    const values = synthesize(seconds, count, 101 + index * 7919);

    // Scale so typical deflections fill the strip, with rare peaks clipped.
    let ss = 0;
    for (const v of values) ss += v * v;
    const sd = Math.sqrt(ss / count) || 1;
    const mid = height / 2;
    const gain = (height * 0.12) / sd;
    const limit = height * 0.47;

    let d = "";
    for (let i = 0; i < count; i += 1) {
      const x = (i / (count - 1)) * width;
      const y = mid - Math.max(-limit, Math.min(limit, values[i] * gain));
      d += `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(2)}`;
    }

    svg.setAttribute("viewBox", `0 0 ${width.toFixed(1)} ${height}`);
    let path = svg.querySelector("path.eeg");
    if (!path) {
      path = document.createElementNS(SVG_NS, "path");
      path.setAttribute("class", "eeg");
      path.setAttribute("pathLength", "1");
      path.setAttribute("vector-effect", "non-scaling-stroke");
      svg.replaceChildren(path); // replaces the static fallback trace
    }
    path.setAttribute("d", d);
  };

  const renderAll = () => traces.forEach(render);
  renderAll();

  let pending = 0;
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(pending);
    pending = requestAnimationFrame(renderAll);
  });
  traces.forEach((svg) => observer.observe(svg));
})();
