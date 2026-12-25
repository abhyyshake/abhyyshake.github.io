function initSite() {
  // Highlight current page in the navigation bar
  const normalizePath = (p) => {
    if (!p || p === "/") return "/index.html";
    return p.endsWith("/") ? `${p}index.html` : p;
  };

  const currentPath = normalizePath(window.location.pathname);
  document.querySelectorAll(".site-nav a").forEach((link) => {
    const href = link.getAttribute("href");
    if (!href || href.startsWith("#")) return;
    try {
      const url = new URL(href, window.location.href);
      if (!url.hash && normalizePath(url.pathname) === currentPath) {
        link.classList.add("is-active");
        link.setAttribute("aria-current", "page");
      }
    } catch {
      // Ignore invalid URLs
    }
  });

  // Minimal fine-ink neural network animation in the homepage hero
  const canvas = document.getElementById("neural-canvas");
  if (canvas && canvas.getContext) {
    initNeuralCanvas(canvas);
  }

  // Native <dialog> lightbox for project figures and About photos
  const triggers = document.querySelectorAll("[data-lightbox]");
  if (triggers.length > 0) {
    const dialog = document.createElement("dialog");
    dialog.className = "lightbox";
    dialog.setAttribute("aria-label", "Expanded image preview");
    dialog.innerHTML = `
      <div class="lightbox-inner">
        <button type="button" class="lightbox-close" aria-label="Close preview">Close</button>
        <img class="lightbox-img" src="" alt="">
        <p class="lightbox-caption"></p>
      </div>
    `;
    document.body.appendChild(dialog);

    const imgEl = dialog.querySelector(".lightbox-img");
    const capEl = dialog.querySelector(".lightbox-caption");
    const closeBtn = dialog.querySelector(".lightbox-close");

    triggers.forEach((btn) => {
      btn.addEventListener("click", () => {
        const img = btn.querySelector("img");
        if (!img) return;
        imgEl.src = img.currentSrc || img.src;
        imgEl.alt = img.alt || "";
        const caption = btn.getAttribute("data-caption") || img.alt || "";
        capEl.textContent = caption;
        capEl.hidden = !caption;
        dialog.showModal();
      });
    });

    closeBtn.addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) dialog.close();
    });
  }

  // Copy email button on Contact page
  document.querySelectorAll("[data-copy]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const value = btn.getAttribute("data-copy");
      if (!value || !navigator.clipboard) return;
      try {
        await navigator.clipboard.writeText(value);
        const original = btn.textContent;
        btn.textContent = "Copied";
        setTimeout(() => {
          btn.textContent = original;
        }, 1800);
      } catch {
        // Clipboard permission denied
      }
    });
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initSite);
} else {
  initSite();
}

function initNeuralCanvas(canvas) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const container = canvas.parentElement;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const layerSpec = [3, 5, 6, 5, 3];

  let width = 0;
  let height = 0;
  let dpr = 1;
  let nodes = [];
  let edges = [];
  let pulses = [];
  let pointer = { x: -999, y: -999, active: false };
  let rafId = null;
  let running = false;
  let lastTime = 0;
  let spawnAccumulator = 0;

  function buildNetwork() {
    nodes = [];
    edges = [];
    const padX = 7;
    const padY = 10;
    const usableW = Math.max(width - padX * 2, 100);
    const usableH = Math.max(height - padY * 2, 48);
    const layerCount = layerSpec.length;

    const layers = [];
    for (let l = 0; l < layerCount; l++) {
      const count = layerSpec[l];
      const lx = padX + (usableW * l) / (layerCount - 1);
      const layerNodes = [];
      for (let i = 0; i < count; i++) {
        const ratio = count === 1 ? 0.5 : i / (count - 1);
        const spread = count === 6 ? 1 : count === 5 ? 0.88 : 0.64;
        const ly = height / 2 + (ratio - 0.5) * usableH * spread;
        const node = {
          layer: l,
          baseX: lx,
          baseY: ly,
          x: lx,
          y: ly,
          phaseX: l * 1.3 + i * 1.9,
          phaseY: l * 0.9 + i * 2.4,
          energy: 0,
          ripple: 0,
          outgoing: []
        };
        nodes.push(node);
        layerNodes.push(node);
      }
      layers.push(layerNodes);
    }

    // Connect each neuron to nearby neighbors in the next layer for clean, legible synapses
    for (let l = 0; l < layerCount - 1; l++) {
      const srcLayer = layers[l];
      const dstLayer = layers[l + 1];
      for (let i = 0; i < srcLayer.length; i++) {
        const a = srcLayer[i];
        const aNorm = srcLayer.length === 1 ? 0.5 : i / (srcLayer.length - 1);
        for (let j = 0; j < dstLayer.length; j++) {
          const b = dstLayer[j];
          const bNorm = dstLayer.length === 1 ? 0.5 : j / (dstLayer.length - 1);
          const dist = Math.abs(aNorm - bNorm);
          if (dist <= 0.55) {
            const edge = {
              from: a,
              to: b,
              weight: 0.45 + 0.55 * (1 - dist / 0.55),
              glow: 0
            };
            edges.push(edge);
            a.outgoing.push(edge);
          }
        }
      }
    }
  }

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const nextW = rect.width || (container ? container.clientWidth : 0) || 440;
    const nextH = rect.height || 92;
    if (!nextW || !nextH) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = nextW;
    height = nextH;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildNetwork();
    if (reducedMotion) {
      renderStatic();
    }
  }

  function cubicPoint(edge, t) {
    const x0 = edge.from.x;
    const y0 = edge.from.y;
    const x3 = edge.to.x;
    const y3 = edge.to.y;
    const dx = (x3 - x0) * 0.48;
    const x1 = x0 + dx;
    const y1 = y0;
    const x2 = x3 - dx;
    const y2 = y3;
    const u = 1 - t;
    const tt = t * t;
    const uu = u * u;
    return {
      x: uu * u * x0 + 3 * uu * t * x1 + 3 * u * tt * x2 + tt * t * x3,
      y: uu * u * y0 + 3 * uu * t * y1 + 3 * u * tt * y2 + tt * t * y3
    };
  }

  function fireFrom(node, strength = 1, maxFanout = 2) {
    if (!node || !node.outgoing.length) return;
    node.energy = Math.min(1, Math.max(node.energy, strength));
    node.ripple = 1;

    const candidates = [...node.outgoing].sort(() => Math.random() - 0.5);
    const count = Math.min(maxFanout, candidates.length);
    for (let k = 0; k < count; k++) {
      if (pulses.length > 36) break;
      const edge = candidates[k];
      pulses.push({
        edge,
        t: 0,
        speed: 0.78 + Math.random() * 0.34,
        strength: strength * (0.86 + Math.random() * 0.14)
      });
    }
  }

  function spawnWave() {
    const inputs = nodes.filter((n) => n.layer === 0);
    if (!inputs.length) return;
    const startNode = inputs[Math.floor(Math.random() * inputs.length)];
    fireFrom(startNode, 0.95, 2);
  }

  function drawEdge(edge, alpha, lineWidth) {
    const x0 = edge.from.x;
    const y0 = edge.from.y;
    const x3 = edge.to.x;
    const y3 = edge.to.y;
    const dx = (x3 - x0) * 0.48;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.bezierCurveTo(x0 + dx, y0, x3 - dx, y3, x3, y3);
    ctx.strokeStyle = `rgba(17, 17, 19, ${alpha.toFixed(3)})`;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }

  function renderFrame(time, dt) {
    ctx.clearRect(0, 0, width, height);

    // Subtle organic breathing of nodes around their layer anchors
    const slow = time * 0.00065;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      n.x = n.baseX + Math.sin(slow + n.phaseX) * 1.4;
      n.y = n.baseY + Math.cos(slow * 0.9 + n.phaseY) * 1.8;
      n.energy = Math.max(0, n.energy - dt * 1.35);
      n.ripple = Math.max(0, n.ripple - dt * 1.65);

      if (pointer.active) {
        const dx = pointer.x - n.x;
        const dy = pointer.y - n.y;
        const d = Math.hypot(dx, dy);
        if (d < 46) {
          const boost = (1 - d / 46) * 0.75;
          n.energy = Math.max(n.energy, boost);
        }
      }
    }

    // Spawn periodic forward-propagation waves
    spawnAccumulator += dt;
    if (spawnAccumulator >= 1.35) {
      spawnAccumulator = 0;
      spawnWave();
    }

    // Update pulses traveling along synapses
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i];
      p.t += dt * p.speed;
      p.edge.glow = Math.max(p.edge.glow, p.strength * 0.65);

      if (p.t >= 1) {
        const target = p.edge.to;
        target.energy = Math.min(1, Math.max(target.energy, p.strength));
        target.ripple = 1;
        // Propagate forward through subsequent layers
        if (target.outgoing.length && p.strength > 0.35) {
          const fanout = target.layer >= 3 ? 1 : Math.random() < 0.65 ? 2 : 1;
          fireFrom(target, p.strength * 0.9, fanout);
        }
        pulses.splice(i, 1);
      }
    }

    // Draw edges
    for (let i = 0; i < edges.length; i++) {
      const e = edges[i];
      e.glow = Math.max(0, e.glow - dt * 1.6);
      const nodeLift = Math.max(e.from.energy, e.to.energy) * 0.16;
      const alpha = 0.075 * e.weight + e.glow * 0.24 + nodeLift;
      drawEdge(e, Math.min(alpha, 0.42), e.glow > 0.08 ? 1.1 : 0.75);
    }

    // Draw moving signal pulses with soft tapered tails along exact Bezier path
    for (let i = 0; i < pulses.length; i++) {
      const p = pulses[i];
      const steps = 6;
      const tailLen = 0.16;
      for (let s = 0; s < steps; s++) {
        const t1 = Math.max(0, p.t - (tailLen * s) / steps);
        const t2 = Math.max(0, p.t - (tailLen * (s + 1)) / steps);
        if (t1 === t2) continue;
        const p1 = cubicPoint(p.edge, t1);
        const p2 = cubicPoint(p.edge, t2);
        const frac = 1 - s / steps;
        ctx.beginPath();
        ctx.moveTo(p2.x, p2.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.strokeStyle = `rgba(17, 17, 19, ${(0.55 * frac * p.strength).toFixed(3)})`;
        ctx.lineWidth = 1.45 * frac;
        ctx.lineCap = "round";
        ctx.stroke();
      }
      const head = cubicPoint(p.edge, Math.min(1, p.t));
      ctx.beginPath();
      ctx.arc(head.x, head.y, 2.05, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(17, 17, 19, ${(0.85 * p.strength).toFixed(3)})`;
      ctx.fill();
    }

    // Draw neurons
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const r = 2.6 + n.energy * 1.15;

      // Subtle expanding activation ring
      if (n.ripple > 0.02) {
        const ringR = r + (1 - n.ripple) * 7.5;
        ctx.beginPath();
        ctx.arc(n.x, n.y, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(17, 17, 19, ${(n.ripple * 0.22).toFixed(3)})`;
        ctx.lineWidth = 0.85;
        ctx.stroke();
      }

      // Clean paper fill + graphite outline; fills smoothly when activated
      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();

      if (n.energy > 0.02) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(17, 17, 19, ${(n.energy * 0.92).toFixed(3)})`;
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(n.x, n.y, r, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(17, 17, 19, ${(0.28 + n.energy * 0.65).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function renderStatic() {
    ctx.clearRect(0, 0, width, height);
    for (const e of edges) {
      drawEdge(e, 0.085 * e.weight, 0.8);
    }
    for (const n of nodes) {
      ctx.beginPath();
      ctx.arc(n.x, n.y, 2.75, 0, Math.PI * 2);
      ctx.fillStyle = n.layer === 2 ? "rgba(17, 17, 19, 0.72)" : "#ffffff";
      ctx.fill();
      ctx.strokeStyle = "rgba(17, 17, 19, 0.35)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function loop(now) {
    if (!running) return;
    if (!nodes.length) resize();
    const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 0.016;
    lastTime = now;
    if (nodes.length) {
      renderFrame(now, dt);
    }
    rafId = requestAnimationFrame(loop);
  }

  function start() {
    if (reducedMotion || running) return;
    running = true;
    lastTime = 0;
    if (pulses.length === 0) spawnWave();
    rafId = requestAnimationFrame(loop);
  }

  function stop() {
    running = false;
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  // Interactive hover and click propagation
  canvas.addEventListener("pointermove", (e) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = e.clientX - rect.left;
    pointer.y = e.clientY - rect.top;
    pointer.active = true;
  });

  canvas.addEventListener("pointerleave", () => {
    pointer.active = false;
  });

  canvas.addEventListener("click", (e) => {
    if (reducedMotion) return;
    const rect = canvas.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    let closest = null;
    let bestDist = Infinity;
    for (const n of nodes) {
      const d = Math.hypot(n.x - cx, n.y - cy);
      if (d < bestDist) {
        bestDist = d;
        closest = n;
      }
    }
    if (closest) {
      if (closest.outgoing.length) {
        fireFrom(closest, 1, 3);
      } else {
        spawnWave();
      }
    }
  });

  // Pause animation when off-screen or tab hidden
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
    else start();
  });

  if ("IntersectionObserver" in window && container) {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && !document.hidden) start();
          else stop();
        }
      },
      { rootMargin: "150px" }
    );
    observer.observe(container);
  }

  if ("ResizeObserver" in window) {
    const ro = new ResizeObserver(() => resize());
    ro.observe(canvas);
  } else {
    window.addEventListener("resize", resize);
  }

  window.addEventListener("load", resize);

  resize();
  if (!reducedMotion) {
    start();
  }
}
