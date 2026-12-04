// Figures for the four research projects, computed in the browser.
// Each one is a small simulation of the idea behind the article, drawn as
// SVG in the site's palette. They replace the static sketches in the HTML,
// which stay as a fallback if JavaScript is off.
(function () {
  const NS = "http://www.w3.org/2000/svg";
  const ACCENT = "#2a5b4f";
  const WARM = "#9a7457";
  const GREY = "#7c817d";
  const GRID = "#d9dbd5";
  const TAU = Math.PI * 2;

  const el = (tag, attrs = {}, parent) => {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    if (parent) parent.appendChild(node);
    return node;
  };
  // Colour and size go in inline styles: the page CSS styles figure text and
  // would override SVG presentation attributes.
  const text = (parent, x, y, content, attrs = {}) => {
    const { fill, "font-size": size, ...rest } = attrs;
    const style = [fill ? `fill: ${fill}` : "", size ? `font-size: ${size}px` : ""].filter(Boolean).join("; ");
    const t = el("text", { x, y, ...rest, ...(style ? { style } : {}) }, parent);
    t.textContent = content;
    return t;
  };
  const pathFrom = (xs, ys) => {
    let d = "";
    for (let i = 0; i < xs.length; i += 1) d += `${i ? "L" : "M"}${xs[i].toFixed(1)} ${ys[i].toFixed(1)}`;
    return d;
  };
  const line = (parent, x1, y1, x2, y2, attrs = {}) =>
    el("line", { x1, y1, x2, y2, stroke: GRID, "stroke-width": 0.7, ...attrs }, parent);

  // Deterministic random numbers so figures look the same on every visit.
  const random = (seed) => () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const gaussian = (r) => () => {
    const u = Math.max(r(), 1e-12);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * r());
  };

  // In-place radix-2 FFT (inverse when `inverse` is true).
  const fft = (re, im, inverse) => {
    const n = re.length;
    for (let i = 1, j = 0; i < n; i += 1) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        [re[i], re[j]] = [re[j], re[i]];
        [im[i], im[j]] = [im[j], im[i]];
      }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = ((inverse ? 1 : -1) * TAU) / len;
      for (let i = 0; i < n; i += len) {
        for (let k = 0; k < len / 2; k += 1) {
          const wr = Math.cos(ang * k);
          const wi = Math.sin(ang * k);
          const ar = re[i + k + len / 2];
          const ai = im[i + k + len / 2];
          const xr = ar * wr - ai * wi;
          const xi = ar * wi + ai * wr;
          re[i + k + len / 2] = re[i + k] - xr;
          im[i + k + len / 2] = im[i + k] - xi;
          re[i + k] += xr;
          im[i + k] += xi;
        }
      }
    }
    if (inverse) for (let i = 0; i < n; i += 1) { re[i] /= n; im[i] /= n; }
  };

  // ---------------------------------------------------------------------
  // 1. Dynamical fidelity: a chaotic signal and a surrogate with the same
  //    power spectrum, both delay-embedded. Same spectrum, different dynamics.
  // ---------------------------------------------------------------------
  const phaseFigure = (svg) => {
    const N = 2048;
    const x = new Float64Array(N);
    let s = [1, 1, 1];
    const f = ([a, b, c]) => [10 * (b - a), a * (28 - c) - b, a * b - (8 / 3) * c];
    const dt = 0.01;
    const rk = () => {
      const k1 = f(s);
      const k2 = f(s.map((v, j) => v + (dt / 2) * k1[j]));
      const k3 = f(s.map((v, j) => v + (dt / 2) * k2[j]));
      const k4 = f(s.map((v, j) => v + dt * k3[j]));
      s = s.map((v, j) => v + (dt / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]));
    };
    for (let i = 0; i < 1500; i += 1) rk();
    for (let i = 0; i < N; i += 1) {
      rk(); rk(); rk();
      x[i] = s[0];
    }

    // Phase-randomised surrogate: keep every amplitude, scramble the phases.
    const re = Float64Array.from(x);
    const im = new Float64Array(N);
    fft(re, im, false);
    const r = random(7);
    for (let k = 1; k < N / 2; k += 1) {
      const mag = Math.hypot(re[k], im[k]);
      const ph = r() * TAU;
      re[k] = mag * Math.cos(ph);
      im[k] = mag * Math.sin(ph);
      re[N - k] = re[k];
      im[N - k] = -im[k];
    }
    fft(re, im, true);
    const surrogate = re;

    const lag = 5;
    let lo = Infinity;
    let hi = -Infinity;
    for (const series of [x, surrogate]) for (const v of series) { lo = Math.min(lo, v); hi = Math.max(hi, v); }

    const panel = (series, x0, color, label) => {
      const size = 128;
      const y0 = 20;
      const P = (v) => ((v - lo) / (hi - lo)) * size;
      line(svg, x0, y0 + size, x0 + size, y0 + size);
      line(svg, x0, y0, x0, y0 + size);
      const xs = [];
      const ys = [];
      for (let i = lag; i < series.length; i += 1) {
        xs.push(x0 + P(series[i]));
        ys.push(y0 + size - P(series[i - lag]));
      }
      el("path", { d: pathFrom(xs, ys), fill: "none", stroke: color, "stroke-width": 0.55, "stroke-opacity": 0.75, "stroke-linejoin": "round" }, svg);
      text(svg, x0, 166, label);
    };
    panel(x, 22, ACCENT, "signal");
    panel(surrogate, 170, WARM, "same-spectrum surrogate");
  };

  // ---------------------------------------------------------------------
  // 2. Nonextensive statistics: heavy-tailed samples on a log scale, with
  //    the q-Gaussian they come from and a Gaussian of the same peak.
  // ---------------------------------------------------------------------
  const distributionFigure = (svg) => {
    const q = 1.6;
    const nu = (3 - q) / (q - 1); // Student-t form of the q-Gaussian
    const r = random(11);
    const g = gaussian(r);
    const gammaSample = (k) => {
      // Marsaglia and Tsang, for shape k >= 1
      const d = k - 1 / 3;
      const c = 1 / Math.sqrt(9 * d);
      for (;;) {
        let z;
        let v;
        do { z = g(); v = 1 + c * z; } while (v <= 0);
        v = v * v * v;
        const u = r();
        if (Math.log(u) < 0.5 * z * z + d - d * v + d * Math.log(v)) return d * v;
      }
    };
    const n = 40000;
    const width = 0.45;
    const range = 9;
    const bins = new Float64Array(Math.round((2 * range) / width));
    for (let i = 0; i < n; i += 1) {
      const t = g() / Math.sqrt((2 * gammaSample(nu / 2)) / nu);
      const b = Math.floor((t + range) / width);
      if (b >= 0 && b < bins.length) bins[b] += 1;
    }

    const lgamma = (z) => {
      // Lanczos approximation
      const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
      let x = z;
      let y = z;
      let tmp = x + 5.5;
      tmp -= (x + 0.5) * Math.log(tmp);
      let ser = 1.000000000190015;
      for (const cj of c) ser += cj / ++y;
      return -tmp + Math.log((2.5066282746310005 * ser) / x);
    };
    const tPdf = (t) =>
      Math.exp(lgamma((nu + 1) / 2) - lgamma(nu / 2)) / Math.sqrt(nu * Math.PI) * Math.pow(1 + (t * t) / nu, -(nu + 1) / 2);
    const peak = tPdf(0);
    const sigma = 1 / (Math.sqrt(TAU) * peak);
    const gPdf = (t) => peak * Math.exp(-(t * t) / (2 * sigma * sigma));

    const X = (t) => 24 + ((t + range) / (2 * range)) * 280;
    const yMin = -4.2;
    const Y = (p) => 18 + ((0 - Math.log10(p)) / (0 - yMin)) * 128;

    for (const e of [0, -1, -2, -3, -4]) line(svg, 24, Y(Math.pow(10, e)), 304, Y(Math.pow(10, e)));
    text(svg, 24, 14, "log density", { "font-size": 7 });

    const curve = (pdf, attrs) => {
      const xs = [];
      const ys = [];
      for (let t = -range; t <= range; t += 0.05) {
        const p = pdf(t);
        if (Math.log10(p) < yMin) continue;
        xs.push(X(t));
        ys.push(Y(p));
      }
      el("path", { d: pathFrom(xs, ys), fill: "none", ...attrs }, svg);
    };
    curve(gPdf, { stroke: WARM, "stroke-width": 1, "stroke-dasharray": "3 2.5", "stroke-opacity": 0.85 });
    curve(tPdf, { stroke: ACCENT, "stroke-width": 1.2 });

    bins.forEach((count, b) => {
      if (!count) return;
      const p = count / (n * width);
      if (Math.log10(p) < yMin) return;
      el("circle", { cx: X(-range + (b + 0.5) * width), cy: Y(p), r: 1.5, fill: "none", stroke: GREY, "stroke-width": 0.6 }, svg);
    });

    text(svg, 304, 34, `q-Gaussian, q = ${q}`, { fill: ACCENT, "text-anchor": "end" });
    text(svg, X(-1.9), 50, "Gaussian", { fill: WARM, "text-anchor": "end" });
    text(svg, 24, 166, "sampled signal amplitude");
  };

  // ---------------------------------------------------------------------
  // 3. Microelectrode recording along the electrode track. Activity rises
  //    inside the subthalamic nucleus; a nonlinear feature computed from
  //    this same trace (Katz fractal dimension) steps up at entry.
  // ---------------------------------------------------------------------
  const signalFigure = (svg) => {
    const n = 1500;
    const r = random(23);
    const g = gaussian(r);
    const entry = 0.4;
    const exit = 0.78;
    const v = new Float64Array(n);
    let burst = 0;
    for (let i = 0; i < n; i += 1) {
      const d = i / n;
      const inside = d > entry && d < exit;
      const noise = inside ? 2.1 : d >= exit ? 1.15 : 0.9;
      v[i] += g() * noise;
      burst = inside && r() < 0.01 ? 18 : Math.max(0, burst - 1);
      const rate = inside ? (burst ? 0.16 : 0.035) : 0.004;
      if (r() < rate && i < n - 4) {
        const a = (inside ? 6 : 4.5) + r() * 3;
        v[i] -= a;
        v[i + 1] += a * 0.45;
        v[i + 2] += a * 0.2;
      }
    }

    const x0 = 22;
    const w = 282;
    const X = (i) => x0 + (i / (n - 1)) * w;
    el("rect", { x: X(entry * n), y: 14, width: X(exit * n) - X(entry * n), height: 140, fill: ACCENT, "fill-opacity": 0.06 }, svg);
    line(svg, X(entry * n), 14, X(entry * n), 154, { stroke: ACCENT, "stroke-opacity": 0.5, "stroke-dasharray": "2 2" });
    line(svg, X(exit * n), 14, X(exit * n), 154, { stroke: ACCENT, "stroke-opacity": 0.3, "stroke-dasharray": "2 2" });
    text(svg, X(entry * n) + 4, 24, "STN", { fill: ACCENT });

    const mid = 58;
    const xs = [];
    const ys = [];
    for (let i = 0; i < n; i += 1) {
      xs.push(X(i));
      ys.push(mid - Math.max(-32, Math.min(32, v[i] * 2.6)));
    }
    el("path", { d: pathFrom(xs, ys), fill: "none", stroke: GREY, "stroke-width": 0.45, "stroke-linejoin": "round" }, svg);

    // Katz fractal dimension over sliding windows.
    const win = 90;
    const stepN = 12;
    const fx = [];
    const fv = [];
    for (let s = 0; s + win <= n; s += stepN) {
      let L = 0;
      let dmax = 0;
      for (let i = s + 1; i < s + win; i += 1) {
        L += Math.hypot(1, v[i] - v[i - 1]);
        dmax = Math.max(dmax, Math.hypot(i - s, v[i] - v[s]));
      }
      const k = win - 1;
      fv.push(Math.log10(k) / (Math.log10(k) + Math.log10(dmax / L)));
      fx.push(X(s + win / 2));
    }
    const smooth = fv.map((_, i) => {
      let t = 0;
      let c = 0;
      for (let j = Math.max(0, i - 2); j <= Math.min(fv.length - 1, i + 2); j += 1) { t += fv[j]; c += 1; }
      return t / c;
    });
    const fMin = Math.min(...smooth);
    const fMax = Math.max(...smooth);
    const FY = (val) => 148 - ((val - fMin) / (fMax - fMin)) * 40;
    line(svg, x0, 148, x0 + w, 148);
    el("path", { d: pathFrom(fx, smooth.map(FY)), fill: "none", stroke: ACCENT, "stroke-width": 1.2, "stroke-linejoin": "round" }, svg);
    text(svg, x0, 166, "Katz fractal dimension, by depth");
  };

  // ---------------------------------------------------------------------
  // 4. Enzymatic synthesis of amoxicillin in a batch reactor:
  //    HPGME + 6-APA -> amoxicillin, with hydrolysis of donor and product.
  //    The band shows amoxicillin when rate constants vary by +/-20%.
  // ---------------------------------------------------------------------
  const modelFigure = (svg) => {
    const T = 30;
    const dt = 0.05;
    const simulate = (k1, k2, k3) => {
      let s = [1, 0.6, 0]; // HPGME, 6-APA, amoxicillin
      const f = ([e, a, p]) => [-k1 * e * a - k2 * e, -k1 * e * a + k3 * p, k1 * e * a - k3 * p];
      const out = [s.slice()];
      for (let t = 0; t < T; t += dt) {
        const a1 = f(s);
        const a2 = f(s.map((v, j) => v + (dt / 2) * a1[j]));
        const a3 = f(s.map((v, j) => v + (dt / 2) * a2[j]));
        const a4 = f(s.map((v, j) => v + dt * a3[j]));
        s = s.map((v, j) => v + (dt / 6) * (a1[j] + 2 * a2[j] + 2 * a3[j] + a4[j]));
        out.push(s.slice());
      }
      return out;
    };
    const k = [0.5, 0.05, 0.07];
    const nominal = simulate(...k);
    const variants = [];
    for (const m1 of [0.8, 1.2]) for (const m2 of [0.8, 1.2]) for (const m3 of [0.8, 1.2]) {
      variants.push(simulate(k[0] * m1, k[1] * m2, k[2] * m3));
    }

    const x0 = 28;
    const X = (i) => x0 + (i / (nominal.length - 1)) * 274;
    const Y = (c) => 150 - c * 128;
    for (const c of [0, 0.25, 0.5, 0.75, 1]) line(svg, x0, Y(c), 302, Y(c));
    text(svg, x0, 12, "concentration", { "font-size": 7 });

    const lo = nominal.map((_, i) => Math.min(...variants.map((vr) => vr[i][2])));
    const hi = nominal.map((_, i) => Math.max(...variants.map((vr) => vr[i][2])));
    let band = "";
    hi.forEach((c, i) => { band += `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(c).toFixed(1)}`; });
    for (let i = lo.length - 1; i >= 0; i -= 1) band += `L${X(i).toFixed(1)} ${Y(lo[i]).toFixed(1)}`;
    el("path", { d: `${band}Z`, fill: ACCENT, "fill-opacity": 0.13, stroke: "none" }, svg);

    const series = (j, attrs) =>
      el("path", { d: pathFrom(nominal.map((_, i) => X(i)), nominal.map((s) => Y(s[j]))), fill: "none", ...attrs }, svg);
    series(0, { stroke: WARM, "stroke-width": 0.9, "stroke-opacity": 0.85 });
    series(1, { stroke: GREY, "stroke-width": 0.9 });
    series(2, { stroke: ACCENT, "stroke-width": 1.3 });

    let peak = 0;
    nominal.forEach((s, i) => { if (s[2] > nominal[peak][2]) peak = i; });
    text(svg, X(peak) + 4, Y(hi[peak]) - 5, "amoxicillin", { fill: ACCENT });
    const at = (fraction, j) => {
      const i = Math.round((nominal.length - 1) * fraction);
      return [X(i), Y(nominal[i][j])];
    };
    const [hx, hy] = at(0.07, 0);
    text(svg, hx + 5, hy - 2, "HPGME", { fill: WARM });
    const [ax, ay] = at(0.72, 1);
    text(svg, ax, ay - 6, "6-APA");
    text(svg, x0, 166, "time, band: rate constants ±20%");
  };

  const figures = {
    phase: [phaseFigure, "Delay embedding of a chaotic signal and of a surrogate with the same power spectrum"],
    distribution: [distributionFigure, "Heavy-tailed sample distribution on a log scale with q-Gaussian and Gaussian curves"],
    signal: [signalFigure, "Simulated microelectrode recording along the electrode track, with Katz fractal dimension rising inside the subthalamic nucleus"],
    model: [modelFigure, "Batch reactor model of enzymatic amoxicillin synthesis with a parameter sensitivity band"],
  };

  document.querySelectorAll(".scientific-figure[data-figure]").forEach((box) => {
    const entry = figures[box.dataset.figure];
    const svg = box.querySelector("svg");
    if (!entry || !svg) return;
    try {
      const fresh = el("svg", { viewBox: "0 0 320 180", role: "img", "aria-label": entry[1] });
      entry[0](fresh);
      svg.replaceWith(fresh);
    } catch (error) {
      // Keep the static sketch if anything goes wrong.
    }
  });
})();
