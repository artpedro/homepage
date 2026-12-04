// Hero strange attractor with a bifurcation strip.
// - The big canvas animates the current system.
// - "next system" cycles Lorenz, Rössler, Aizawa, Thomas.
// - The strip under the caption is that system's bifurcation diagram
//   (local maxima of one variable against a parameter). Dragging along it,
//   or using the arrow keys, changes the parameter live, so the attractor
//   moves between fixed point, periodic orbits and chaos.
(function () {
  const canvas = document.getElementById("lorenz");
  if (!canvas) return;
  const context = canvas.getContext("2d");
  if (!context) return;
  const nameLabel = document.getElementById("attractor-name");
  const nextButton = document.getElementById("attractor-next");
  const strip = document.getElementById("bifurcation");
  const stripContext = strip ? strip.getContext("2d") : null;
  const stripMin = document.getElementById("bifurcation-min");
  const stripMax = document.getElementById("bifurcation-max");
  const stripHint = document.getElementById("bifurcation-hint");

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ACCENT = "42, 91, 79";
  let visible = true;

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
  }).observe(canvas);

  // Derivatives write into `out` to keep the bifurcation sweep allocation-free.
  const systems = [
    {
      title: "LORENZ SYSTEM",
      label: "Lorenz attractor",
      symbol: "ρ",
      name: (p) => `σ 10 · ρ ${p.toFixed(1)} · β 8/3`,
      range: [10, 180],
      initial: 28,
      dt: 0.006,
      start: [0.1, 0, 0],
      perFrame: 4,
      trail: 12000,
      f: (s, p, o) => {
        o[0] = 10 * (s[1] - s[0]);
        o[1] = s[0] * (p - s[2]) - s[1];
        o[2] = s[0] * s[1] - (8 / 3) * s[2];
      },
      // Viewed 15° off the x–z plane, so the two lobes sit side by side
      // (looking along x = y would stack them). Scaled with ρ so the
      // attractor keeps its size.
      fixedView: (s, w, h, p) => {
        const k = (h / 72) * (28 / Math.max(p, 24));
        const across = 0.966 * s[0] + 0.259 * s[1];
        const depth = -0.259 * s[0] + 0.966 * s[1];
        return [w / 2 + across * k * 0.955, h * 0.9 - (s[2] + depth * 0.12) * k];
      },
      bif: { dt: 0.005, variable: 2, scale: (v, p) => v / p, tol: 0.004, aperiodic: "chaotic" },
    },
    {
      title: "RÖSSLER SYSTEM",
      label: "Rössler attractor",
      symbol: "c",
      name: (p) => `a 0.2 · b 0.2 · c ${p.toFixed(2)}`,
      range: [2, 6.5],
      initial: 6.2,
      dt: 0.012,
      start: [1, 1, 0],
      perFrame: 6,
      trail: 16000,
      f: (s, p, o) => {
        o[0] = -s[1] - s[2];
        o[1] = s[0] + 0.2 * s[1];
        o[2] = 0.2 + s[2] * (s[0] - p);
      },
      view: (s) => [s[0] - 0.35 * s[1], -(0.55 * s[1] + 0.5 * s[2])],
      bif: { dt: 0.02, variable: 0, scale: (v) => v, tol: 0.03, aperiodic: "chaotic" },
    },
    {
      title: "AIZAWA SYSTEM",
      label: "Aizawa attractor",
      symbol: "a",
      name: (p) => `a ${p.toFixed(2)} · b 0.7 · c 0.6 · d 3.5`,
      // Above a ~ 0.98 the attractor collapses onto a fixed point on the axis.
      range: [0.6, 0.97],
      initial: 0.95,
      dt: 0.01,
      start: [0.1, 0, 0],
      perFrame: 8,
      trail: 15000,
      f: (s, p, o) => {
        const x = s[0];
        const y = s[1];
        const z = s[2];
        o[0] = (z - 0.7) * x - 3.5 * y;
        o[1] = 3.5 * x + (z - 0.7) * y;
        o[2] = 0.6 + p * z - (z * z * z) / 3 - (x * x + y * y) * (1 + 0.25 * z) + 0.1 * z * x * x * x;
      },
      view: (s) => [s[0] - 0.25 * s[1], -(s[2] + 0.35 * s[1])],
      bif: { dt: 0.01, variable: 2, scale: (v) => v, tol: 0.004, aperiodic: "aperiodic" },
    },
    {
      title: "THOMAS SYSTEM",
      label: "Thomas cyclically symmetric attractor",
      symbol: "b",
      name: (p) => `b ${p.toFixed(3)}`,
      // Period doubling, symmetric periodic windows and bursts of chaos.
      range: [0.1, 0.24],
      initial: 0.194,
      dt: 0.05,
      start: [0.1, 0, 0],
      perFrame: 5,
      trail: 13500,
      f: (s, p, o) => {
        o[0] = Math.sin(s[1]) - p * s[0];
        o[1] = Math.sin(s[2]) - p * s[1];
        o[2] = Math.sin(s[0]) - p * s[2];
      },
      view: (s) => [s[0] - 0.45 * s[2], -(s[1] + 0.3 * s[2])],
      bif: { dt: 0.05, variable: 0, scale: (v) => v, tol: 0.01, aperiodic: "chaotic" },
    },
  ];
  systems.forEach((sys) => {
    sys.param = sys.initial;
    sys.diagram = null;
  });

  let current = 0;
  let state = [0, 0, 0];
  let points = [];
  let bounds = null;
  const d = [0, 0, 0];

  const eulerStep = (sys, s, dt) => {
    sys.f(s, sys.param, d);
    return [s[0] + d[0] * dt, s[1] + d[1] * dt, s[2] + d[2] * dt];
  };

  const step = () => {
    const sys = systems[current];
    state = eulerStep(sys, state, sys.dt);
    points.push(state);
    if (points.length > sys.trail) points.shift();
  };

  // ---------- Fitting the non-Lorenz systems into the frame ----------
  // Bounds are the union over several parameter values, so the scale stays
  // put while someone drags across regimes.
  const measureBounds = (sys) => {
    const b = { u0: Infinity, u1: -Infinity, v0: Infinity, v1: -Infinity };
    const saved = sys.param;
    for (let n = 0; n <= 4; n += 1) {
      sys.param = sys.range[0] + ((sys.range[1] - sys.range[0]) * n) / 4;
      let s = sys.start.slice();
      for (let i = 0; i < 3000; i += 1) s = eulerStep(sys, s, sys.dt);
      for (let i = 0; i < 6000; i += 1) {
        s = eulerStep(sys, s, sys.dt);
        if (!Number.isFinite(s[0])) break;
        const [u, v] = sys.view(s);
        b.u0 = Math.min(b.u0, u);
        b.u1 = Math.max(b.u1, u);
        b.v0 = Math.min(b.v0, v);
        b.v1 = Math.max(b.v1, v);
      }
    }
    sys.param = saved;
    return b;
  };

  // Framing for the fitted systems follows the live trail and eases toward
  // it, so each regime stays well framed while someone drags. `bounds` (the
  // union over the whole parameter range) sets the smallest allowed frame,
  // so a fixed point doesn't zoom in forever.
  let frame = null;
  const updateFrame = (immediate) => {
    const sys = systems[current];
    if (!sys.view || !points.length) return;
    let u0 = Infinity;
    let u1 = -Infinity;
    let v0 = Infinity;
    let v1 = -Infinity;
    for (let i = 0; i < points.length; i += 4) {
      const [u, v] = sys.view(points[i]);
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      v0 = Math.min(v0, v);
      v1 = Math.max(v1, v);
    }
    const minU = (bounds.u1 - bounds.u0) * 0.2;
    const minV = (bounds.v1 - bounds.v0) * 0.2;
    if (u1 - u0 < minU) {
      const c = (u0 + u1) / 2;
      u0 = c - minU / 2;
      u1 = c + minU / 2;
    }
    if (v1 - v0 < minV) {
      const c = (v0 + v1) / 2;
      v0 = c - minV / 2;
      v1 = c + minV / 2;
    }
    const target = { u0, u1, v0, v1 };
    if (immediate || !frame) {
      frame = target;
      return;
    }
    const k = 0.05;
    for (const key of ["u0", "u1", "v0", "v1"]) frame[key] += (target[key] - frame[key]) * k;
  };

  const project = (s, w, h) => {
    const sys = systems[current];
    if (sys.fixedView) return sys.fixedView(s, w, h, sys.param);
    const b = frame || bounds;
    const scale = Math.min((w * 0.66) / (b.u1 - b.u0), (h * 0.7) / (b.v1 - b.v0));
    const [u, v] = sys.view(s);
    return [w / 2 + (u - (b.u0 + b.u1) / 2) * scale, h * 0.47 + (v - (b.v0 + b.v1) / 2) * scale];
  };

  // ---------- Main canvas ----------
  const draw = () => {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
    }
    context.setTransform(dpr, 0, 0, dpr, 0, 0);
    context.clearRect(0, 0, rect.width, rect.height);

    updateFrame(reducedMotion);
    // The trail fades from old to new. It is drawn in a few dozen batches,
    // each with its own opacity, so long trails stay cheap to draw.
    context.lineWidth = 0.85;
    const count = points.length;
    if (count < 2) return;
    const batches = Math.min(64, count - 1);
    const projected = points.map((p) => project(p, rect.width, rect.height));
    for (let b = 0; b < batches; b += 1) {
      const from = Math.floor((b * (count - 1)) / batches);
      const to = Math.floor(((b + 1) * (count - 1)) / batches);
      context.strokeStyle = `rgba(${ACCENT}, ${0.06 + ((b + 0.5) / batches) * 0.82})`;
      context.beginPath();
      context.moveTo(projected[from][0], projected[from][1]);
      for (let i = from + 1; i <= to; i += 1) context.lineTo(projected[i][0], projected[i][1]);
      context.stroke();
    }
  };

  // ---------- Bifurcation diagram ----------
  const COLUMNS = 280;

  // Period of a sequence of maxima: 1..8 if it repeats, 0 if it doesn't.
  const periodOf = (maxima, tol) => {
    const m = maxima.slice(-32);
    for (let k = 1; k <= 8; k += 1) {
      if (m.length < k + 4) break;
      let repeats = true;
      for (let i = 0; i + k < m.length; i += 1) {
        if (Math.abs(m[i] - m[i + k]) > tol) {
          repeats = false;
          break;
        }
      }
      if (repeats) return k;
    }
    return 0;
  };

  const rk4 = (sys, s, p, dt, k1, k2, k3, k4, t) => {
    sys.f(s, p, k1);
    for (let j = 0; j < 3; j += 1) t[j] = s[j] + (dt / 2) * k1[j];
    sys.f(t, p, k2);
    for (let j = 0; j < 3; j += 1) t[j] = s[j] + (dt / 2) * k2[j];
    sys.f(t, p, k3);
    for (let j = 0; j < 3; j += 1) t[j] = s[j] + dt * k3[j];
    sys.f(t, p, k4);
    for (let j = 0; j < 3; j += 1) s[j] += (dt / 6) * (k1[j] + 2 * k2[j] + 2 * k3[j] + k4[j]);
  };

  // Sweeps the parameter left to right, carrying the state across columns.
  // Runs in small time slices so the page never stalls; the strip fills in
  // from left to right as it goes.
  const computeDiagram = (sys) => {
    if (sys.diagram) return;
    const diagram = { columns: new Array(COLUMNS).fill(null), done: 0, range: null };
    sys.diagram = diagram;
    const { dt, variable, scale, tol } = sys.bif;
    const s = sys.start.slice();
    const k1 = [0, 0, 0];
    const k2 = [0, 0, 0];
    const k3 = [0, 0, 0];
    const k4 = [0, 0, 0];
    const t = [0, 0, 0];

    const runColumn = (c) => {
      const p = sys.range[0] + ((sys.range[1] - sys.range[0]) * c) / (COLUMNS - 1);
      const transient = c === 0 ? 5000 : 1800;
      for (let i = 0; i < transient; i += 1) rk4(sys, s, p, dt, k1, k2, k3, k4, t);
      const maxima = [];
      let a = s[variable];
      let b = a;
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = 0; i < 5000; i += 1) {
        rk4(sys, s, p, dt, k1, k2, k3, k4, t);
        const v = s[variable];
        if (b > a && b >= v) maxima.push(scale(b, p));
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
        a = b;
        b = v;
      }
      const tail = maxima.slice(-6);
      const decaying =
        tail.length === 6 && tail.every((v, i) => i === 0 || v < tail[i - 1]) && tail[0] - tail[5] > tol;
      const settled = decaying || hi - lo < 1e-3 * (Math.abs(hi) + 1);
      const values = settled ? [decaying ? tail[5] : scale(s[variable], p)] : maxima;
      const period = settled ? -1 : periodOf(maxima, tol);
      return { p, values, period };
    };

    let c = 0;
    const slice = () => {
      if (sys.diagram !== diagram) return;
      const until = performance.now() + 10;
      while (c < COLUMNS && performance.now() < until) {
        const column = runColumn(c);
        diagram.columns[c] = column;
        diagram.range = null; // recomputed lazily from percentiles
        c += 1;
      }
      diagram.done = c;
      if (systems[current] === sys) {
        drawStrip();
        updateCaption();
      }
      if (c < COLUMNS) setTimeout(slice, 0);
    };
    slice();
  };

  const regimeName = (sys) => {
    const diagram = sys.diagram;
    if (!diagram) return "";
    const c = Math.round(((sys.param - sys.range[0]) / (sys.range[1] - sys.range[0])) * (COLUMNS - 1));
    const column = diagram.columns[c];
    if (!column) return "";
    if (column.period === -1) return "fixed point";
    if (column.period === 0) return sys.bif.aperiodic;
    if (column.period === 1) return "periodic";
    return `period-${column.period}`;
  };

  // Vertical scale from the 1st-99th percentile of all computed maxima,
  // so a few stray transient points can't flatten the picture.
  const diagramRange = (diagram) => {
    if (diagram.range) return diagram.range;
    const all = [];
    diagram.columns.forEach((column) => {
      if (column) column.values.forEach((v) => Number.isFinite(v) && all.push(v));
    });
    if (all.length < 2) return null;
    all.sort((a, b) => a - b);
    const lo = all[Math.floor(all.length * 0.01)];
    const hi = all[Math.min(all.length - 1, Math.ceil(all.length * 0.99))];
    if (!(hi > lo)) return null;
    const extra = (hi - lo) * 0.06;
    diagram.range = [lo - extra, hi + extra];
    return diagram.range;
  };

  const drawStrip = () => {
    if (!strip || !stripContext) return;
    const sys = systems[current];
    const rect = strip.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (strip.width !== Math.round(rect.width * dpr) || strip.height !== Math.round(rect.height * dpr)) {
      strip.width = Math.round(rect.width * dpr);
      strip.height = Math.round(rect.height * dpr);
    }
    const ctx = stripContext;
    const w = rect.width;
    const h = rect.height;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const pad = 4;
    const range = sys.diagram ? diagramRange(sys.diagram) : null;
    if (range) {
      const [y0, y1] = range;
      ctx.fillStyle = `rgba(${ACCENT}, 0.36)`;
      const colW = w / COLUMNS;
      sys.diagram.columns.forEach((column, c) => {
        if (!column) return;
        const x = c * colW;
        column.values.forEach((v) => {
          if (!Number.isFinite(v) || v < y0 || v > y1) return;
          const y = pad + (1 - (v - y0) / (y1 - y0)) * (h - pad * 2);
          ctx.fillRect(x, y, Math.max(colW, 1), 1);
        });
      });
    }

    // Current parameter
    const x = ((sys.param - sys.range[0]) / (sys.range[1] - sys.range[0])) * w;
    ctx.fillStyle = `rgb(${ACCENT})`;
    ctx.fillRect(Math.round(x) - 0.5, 0, 1, h);
    ctx.beginPath();
    ctx.moveTo(x - 4, 0);
    ctx.lineTo(x + 4, 0);
    ctx.lineTo(x, 5);
    ctx.closePath();
    ctx.fill();
  };

  const updateCaption = () => {
    const sys = systems[current];
    const regime = regimeName(sys);
    if (nameLabel) nameLabel.textContent = `${sys.title} / ${sys.name(sys.param)}${regime ? ` / ${regime}` : ""}`;
    if (strip) {
      const digits = sys.range[1] - sys.range[0] < 1 ? 3 : sys.range[1] - sys.range[0] < 10 ? 2 : 1;
      strip.setAttribute("aria-valuemin", String(sys.range[0]));
      strip.setAttribute("aria-valuemax", String(sys.range[1]));
      strip.setAttribute("aria-valuenow", sys.param.toFixed(digits));
      strip.setAttribute("aria-valuetext", `${sys.symbol} ${sys.param.toFixed(digits)}${regime ? `, ${regime}` : ""}`);
      strip.setAttribute("aria-label", `${sys.label} parameter ${sys.symbol}`);
    }
    if (stripMin) stripMin.textContent = `${sys.symbol} ${sys.range[0]}`;
    if (stripMax) stripMax.textContent = String(sys.range[1]);
    if (stripHint) stripHint.textContent = `drag to change ${sys.symbol}`;
    canvas.setAttribute("aria-label", `${sys.label}, numerically integrated`);
  };

  // ---------- Switching systems and parameters ----------
  const fillTrail = (count) => {
    for (let i = 0; i < count; i += 1) step();
  };

  const select = (index) => {
    current = index;
    const sys = systems[current];
    bounds = sys.view ? sys.bounds || (sys.bounds = measureBounds(sys)) : null;
    state = sys.start.slice();
    points = [];
    if (sys.view) for (let i = 0; i < 3000; i += 1) state = eulerStep(sys, state, sys.dt);
    fillTrail(reducedMotion ? sys.trail : sys.view ? Math.round(sys.trail * 0.6) : 400);
    frame = null;
    updateFrame(true);
    computeDiagram(sys);
    updateCaption();
    drawStrip();
  };

  const setParam = (value) => {
    const sys = systems[current];
    sys.param = Math.min(sys.range[1], Math.max(sys.range[0], value));
    // Keep the current state so the trail visibly morphs into the new regime.
    if (reducedMotion) {
      points = [];
      for (let i = 0; i < 1500; i += 1) state = eulerStep(sys, state, sys.dt);
      fillTrail(sys.trail);
      draw();
    }
    if (!state.every(Number.isFinite)) {
      state = sys.start.slice();
      points = [];
    }
    updateCaption();
    drawStrip();
  };

  if (strip) {
    const paramAt = (clientX) => {
      const sys = systems[current];
      const rect = strip.getBoundingClientRect();
      const f = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      return sys.range[0] + f * (sys.range[1] - sys.range[0]);
    };
    let dragging = false;
    strip.addEventListener("pointerdown", (event) => {
      dragging = true;
      strip.setPointerCapture(event.pointerId);
      setParam(paramAt(event.clientX));
    });
    strip.addEventListener("pointermove", (event) => {
      if (dragging) setParam(paramAt(event.clientX));
    });
    const stop = () => {
      dragging = false;
    };
    strip.addEventListener("pointerup", stop);
    strip.addEventListener("pointercancel", stop);
    strip.addEventListener("keydown", (event) => {
      const sys = systems[current];
      const span = sys.range[1] - sys.range[0];
      const stepSize = span / (event.shiftKey ? 20 : 200);
      const keys = {
        ArrowRight: sys.param + stepSize,
        ArrowUp: sys.param + stepSize,
        ArrowLeft: sys.param - stepSize,
        ArrowDown: sys.param - stepSize,
        PageUp: sys.param + span / 10,
        PageDown: sys.param - span / 10,
        Home: sys.range[0],
        End: sys.range[1],
      };
      if (event.key in keys) {
        event.preventDefault();
        setParam(keys[event.key]);
      }
    });
  }

  // Open on the Rössler system; "next system" then goes Aizawa, Thomas, Lorenz.
  select(1);
  draw();

  if (nextButton) {
    nextButton.addEventListener("click", () => {
      select((current + 1) % systems.length);
      draw();
    });
  }

  window.addEventListener("resize", () => {
    drawStrip();
    if (reducedMotion) draw();
  });

  if (reducedMotion) return;

  // True when the live trajectory has stopped moving although the diagram
  // says this parameter has an orbit (it fell into a coexisting fixed point).
  let stillFrames = 0;
  const stuckOnPoint = () => {
    const sys = systems[current];
    sys.f(state, sys.param, d);
    const speed = Math.hypot(d[0], d[1], d[2]);
    stillFrames = speed < 1e-4 ? stillFrames + 1 : 0;
    const regime = regimeName(sys);
    return stillFrames > 30 && regime !== "" && regime !== "fixed point";
  };

  const animate = () => {
    if (visible) {
      for (let i = 0; i < systems[current].perFrame; i += 1) step();
      if (!state.every(Number.isFinite) || stuckOnPoint()) {
        state = systems[current].start.slice();
        points = [];
      }
      draw();
    }
    requestAnimationFrame(animate);
  };
  requestAnimationFrame(animate);
})();
