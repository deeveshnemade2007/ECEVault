// ── INTERACTIVE CANVAS BACKGROUND ─────────────────────
function initInteractiveBackground(isActiveFn) {
  const canvas = document.getElementById('interactiveBgCanvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return;

  const reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let reducedMotion = reducedMotionQuery.matches;
  let width = window.innerWidth;
  let height = window.innerHeight;
  let dpr = 1;
  let isMobile = width < 768;
  let nodes = [];
  let waves = [];
  let rafId = null;
  let lastTime = performance.now();

  const pointer = {
    x: -9999,
    y: -9999,
    prevX: -9999,
    prevY: -9999,
    vx: 0,
    vy: 0,
    speed: 0,
    active: false,
    overBox: false,
    lastWaveTime: 0,
  };

  const INTENSITY = 0.9;
  const BASE_SPACING = 55;
  const BASE_CONN_DIST = 75;
  const REPULSE_RADIUS = 165;
  const SPRING = 0.068;
  const DAMPING = 0.88;
  const WAVE_MIN_SPEED = 14;
  const WAVE_COOLDOWN = 95;
  const RADAR_MAX_R = 28;

  function buildGrid() {
    const spacing = isMobile ? Math.max(BASE_SPACING, 68) : BASE_SPACING;
    const cols = Math.ceil(width / spacing) + 2;
    const rows = Math.ceil(height / spacing) + 2;
    const offsetX = (width - (cols - 1) * spacing) * 0.5;
    const offsetY = (height - (rows - 1) * spacing) * 0.5;
    const list = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const ax = offsetX + c * spacing;
        const ay = offsetY + r * spacing;
        list.push({
          anchorX: ax,
          anchorY: ay,
          x: ax,
          y: ay,
          vx: 0,
          vy: 0,
          phase: r * 0.48 + c * 0.63,
          highlight: 0,
          radarPhase: ((r * 7 + c * 13) % 100) / 100,
        });
      }
    }
    nodes = list;
  }

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    isMobile = width < 768;
    dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    buildGrid();
    if (reducedMotion) renderFrame(performance.now(), 0, true);
  }

  function updatePointer(x, y) {
    if (!pointer.active) {
      pointer.prevX = x;
      pointer.prevY = y;
      pointer.x = x;
      pointer.y = y;
      pointer.active = true;
      return;
    }
    pointer.prevX = pointer.x;
    pointer.prevY = pointer.y;
    pointer.x = x;
    pointer.y = y;
    const dx = pointer.x - pointer.prevX;
    const dy = pointer.y - pointer.prevY;
    pointer.vx = pointer.vx * 0.45 + dx * 0.55;
    pointer.vy = pointer.vy * 0.45 + dy * 0.55;
    pointer.speed = Math.hypot(pointer.vx, pointer.vy);

    const now = performance.now();
    if (!reducedMotion && !pointer.overBox && pointer.speed >= WAVE_MIN_SPEED && now - pointer.lastWaveTime >= WAVE_COOLDOWN) {
      const boost = Math.min(pointer.speed / 48, 1.8);
      waves.push({
        x: pointer.x,
        y: pointer.y,
        radius: 8,
        maxRadius: 150 + boost * 95,
        strength: 1.8 + boost * 2.6,
        alpha: 0.48,
      });
      if (waves.length > 6) waves.shift();
      pointer.lastWaveTime = now;
    }
  }

  function renderFrame(now, dtSec, staticFrame = false) {
    const isDark = (document.documentElement.getAttribute('data-theme') || 'dark') === 'dark';
    const accentRgb = isDark ? '0, 170, 255' : '0, 119, 255';
    const baseLineRgb = isDark ? '46, 62, 92' : '160, 178, 204';
    const baseDotRgb = isDark ? '148, 163, 184' : '100, 116, 139';

    const connDist = isMobile ? Math.max(BASE_CONN_DIST, 82) : BASE_CONN_DIST;
    const connDistSq = connDist * connDist;
    const tSec = now * 0.001;
    const step = Math.min(dtSec * 60, 2.5);

    ctx.clearRect(0, 0, width, height);

    if (!staticFrame) {
      const decay = Math.pow(0.86, step);
      pointer.vx *= decay;
      pointer.vy *= decay;
      pointer.speed = Math.hypot(pointer.vx, pointer.vy);

      for (let i = waves.length - 1; i >= 0; i--) {
        const w = waves[i];
        w.radius += 5.4 * step;
        const progress = w.radius / w.maxRadius;
        w.alpha = Math.max(0, (1 - progress) * 0.42);
        if (w.radius >= w.maxRadius) waves.splice(i, 1);
      }
    }

    const nearestNodes = [];
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      if (!staticFrame) {
        let energy = 0;
        if (pointer.active) {
          const dx = node.x - pointer.x;
          const dy = node.y - pointer.y;
          const distSq = dx * dx + dy * dy;
          const activeRadius = pointer.overBox ? REPULSE_RADIUS * 0.6 : REPULSE_RADIUS;
          if (distSq < activeRadius * activeRadius) {
            const dist = Math.sqrt(distSq) || 0.001;
            const falloff = 1 - dist / activeRadius;
            const boxDamp = pointer.overBox ? 0.25 : 1;
            energy = falloff * boxDamp;
            const nx = dx / dist;
            const ny = dy / dist;
            const speedMult = 1 + Math.min(pointer.speed * 0.09, 2.5);
            const force = falloff * falloff * 0.85 * speedMult * boxDamp * step;
            node.vx += nx * force + pointer.vx * falloff * 0.035 * boxDamp * step;
            node.vy += ny * force + pointer.vy * falloff * 0.035 * boxDamp * step;
            if (!pointer.overBox && dist < 115) nearestNodes.push({ node, dist });
          }
        }

        for (let j = 0; j < waves.length; j++) {
          const w = waves[j];
          const dx = node.x - w.x;
          const dy = node.y - w.y;
          const dist = Math.hypot(dx, dy) || 0.001;
          const band = 26;
          const delta = Math.abs(dist - w.radius);
          if (delta < band) {
            const waveForce = (1 - delta / band) * (1 - w.radius / w.maxRadius);
            const push = w.strength * waveForce * 0.42 * step;
            node.vx += (dx / dist) * push;
            node.vy += (dy / dist) * push;
            energy = Math.max(energy, waveForce * 0.85);
          }
        }

        node.vx += (node.anchorX - node.x) * SPRING * step;
        node.vy += (node.anchorY - node.y) * SPRING * step;
        const damp = Math.pow(DAMPING, step);
        node.vx *= damp;
        node.vy *= damp;
        node.x += node.vx * step;
        node.y += node.vy * step;

        const disp = Math.hypot(node.x - node.anchorX, node.y - node.anchorY);
        const targetHighlight = Math.min(disp / 24, 0.75);
        node.highlight += (Math.max(energy, targetHighlight) - node.highlight) * 0.16 * step;
      }
    }

    ctx.lineWidth = 0.85;
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        const dx = a.x - b.x;
        if (dx > connDist || dx < -connDist) continue;
        const dy = a.y - b.y;
        if (dy > connDist || dy < -connDist) continue;
        const dSq = dx * dx + dy * dy;
        if (dSq <= connDistSq) {
          const distFactor = 1 - Math.sqrt(dSq) / connDist;
          const hi = Math.max(a.highlight, b.highlight);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          if (hi > 0.08) {
            const alpha = Math.min(0.62, 0.14 + hi * 0.46) * distFactor * INTENSITY;
            ctx.strokeStyle = `rgba(${accentRgb}, ${alpha.toFixed(3)})`;
          } else {
            const alpha = (0.34 * distFactor + 0.06) * INTENSITY;
            ctx.strokeStyle = `rgba(${baseLineRgb}, ${alpha.toFixed(3)})`;
          }
          ctx.stroke();
        }
      }
    }

    if (!staticFrame) {
      for (let i = 0; i < waves.length; i++) {
        const w = waves[i];
        ctx.beginPath();
        ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${accentRgb}, ${(w.alpha * INTENSITY).toFixed(3)})`;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    }

    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      const pulse = staticFrame ? 0.5 : 0.5 + 0.5 * Math.sin(tSec * 2.2 + node.phase);
      const r = 1.15 + pulse * 0.55 + node.highlight * 1.85;
      const baseAlpha = (0.2 + pulse * 0.16) * INTENSITY;
      const hiAlpha = Math.min(0.95, baseAlpha + node.highlight * 0.72 * INTENSITY);

      if (node.highlight > 0.14) {
        ctx.beginPath();
        ctx.arc(node.x, node.y, r + 3.8 * node.highlight, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${accentRgb}, ${(node.highlight * 0.18 * INTENSITY).toFixed(3)})`;
        ctx.fill();
      }

      ctx.beginPath();
      ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
      ctx.fillStyle = node.highlight > 0.08
        ? `rgba(${accentRgb}, ${hiAlpha.toFixed(3)})`
        : `rgba(${baseDotRgb}, ${(baseAlpha * 0.85).toFixed(3)})`;
      ctx.fill();
    }

    if (!staticFrame && pointer.active && nearestNodes.length > 0) {
      nearestNodes.sort((a, b) => a.dist - b.dist);
      const limit = isMobile ? 2 : 3;
      for (let i = 0; i < Math.min(limit, nearestNodes.length); i++) {
        const { node, dist } = nearestNodes[i];
        const prox = 1 - dist / 115;
        const phase = (tSec * 0.75 + node.radarPhase) % 1;
        const ringR = 4 + phase * RADAR_MAX_R;
        const ringA = (1 - phase) * prox * 0.55 * INTENSITY;

        ctx.beginPath();
        ctx.arc(node.x, node.y, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${accentRgb}, ${ringA.toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.stroke();

        if (i === 0) {
          const innerPhase = (phase + 0.45) % 1;
          const innerR = 3 + innerPhase * (RADAR_MAX_R * 0.72);
          const innerA = (1 - innerPhase) * prox * 0.35 * INTENSITY;
          ctx.beginPath();
          ctx.arc(node.x, node.y, innerR, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${accentRgb}, ${innerA.toFixed(3)})`;
          ctx.lineWidth = 0.75;
          ctx.stroke();
        }
      }
    }
  }

  function loop(now) {
    const dtSec = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    if (!isActiveFn || isActiveFn()) {
      renderFrame(now, dtSec, false);
    }
    rafId = window.requestAnimationFrame(loop);
  }

  function clearPointer() {
    pointer.active = false;
    pointer.speed = 0;
    pointer.vx = 0;
    pointer.vy = 0;
  }

  const boxSelector = '.home-sem-card, .home-desktop-stats, .home-float-card, .res-picker-card, .file-card, .card, .modal, header, .header, footer, .site-footer, button, a';

  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('mousemove', e => {
    pointer.overBox = Boolean(e.target && e.target.closest && e.target.closest(boxSelector));
    updatePointer(e.clientX, e.clientY);
  }, { passive: true });
  window.addEventListener('touchmove', e => {
    if (e.touches.length > 0) {
      pointer.overBox = Boolean(e.target && e.target.closest && e.target.closest(boxSelector));
      updatePointer(e.touches[0].clientX, e.touches[0].clientY);
    }
  }, { passive: true });
  document.addEventListener('mouseleave', clearPointer);
  window.addEventListener('blur', clearPointer);
  reducedMotionQuery.addEventListener('change', e => {
    reducedMotion = e.matches;
    if (reducedMotion) {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = null;
      renderFrame(performance.now(), 0, true);
    } else if (rafId === null) {
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(loop);
    }
  });

  if (!reducedMotion) {
    lastTime = performance.now();
    rafId = window.requestAnimationFrame(loop);
  }
}
