/**
 * PEYVAND Hero Knowledge-Network & Subtle Islamic Girih Animation
 * Lightweight zero-dependency HTML5 Canvas effect for the Landing Page Hero ONLY.
 * - Drifting luminous nodes (emerald, sage, subtle gold) with dynamic proximity links
 * - Harmonized subtle breathing 8-pointed Islamic geometric star lattice
 * - Responsive node count (scales down on mobile/narrow screens)
 * - Pauses when tab is hidden; renders a single calm static frame when prefers-reduced-motion is enabled
 */

export function initHeroNetwork(canvasId = 'pv-hero-network-canvas') {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  const canvas = document.getElementById(canvasId);
  if (!canvas || !canvas.getContext) return null;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const prefersReduced =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let width = 0;
  let height = 0;
  let dpr = 1;
  let nodes = [];
  let rafId = null;
  let paused = false;
  let tick = 0;

  function computeNodeCount(w) {
    if (w < 540) return 14;
    if (w < 960) return 24;
    return 36;
  }

  function createNodes(w, h) {
    const count = computeNodeCount(w);
    const palette = [
      { r: 168, g: 213, b: 184 }, // Soft Sage #A8D5B8
      { r: 22, g: 163, b: 74 },   // Active Emerald #16A34A
      { r: 200, g: 164, b: 93 }   // Subtle Gold #C8A45D
    ];
    const list = [];
    for (let i = 0; i < count; i++) {
      const col = palette[i % 5 === 0 ? 2 : i % 2];
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.6;
      const speed = 0.16 + Math.random() * 0.24;
      list.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: i % 5 === 0 ? 2.6 : 1.7 + Math.random() * 1.1,
        phase: Math.random() * Math.PI * 2,
        color: col
      });
    }
    return list;
  }

  function resize() {
    const parent = canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    width = Math.max(300, Math.floor(rect.width));
    height = Math.max(260, Math.floor(rect.height));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    nodes = createNodes(width, height);
  }

  function drawSubtleGirih(alpha) {
    const step = width < 640 ? 110 : 136;
    const size = step * 0.24;
    ctx.save();
    ctx.strokeStyle = `rgba(200, 164, 93, ${alpha.toFixed(3)})`;
    ctx.lineWidth = 0.8;
    for (let gx = step * 0.5; gx < width + step; gx += step) {
      for (let gy = step * 0.5; gy < height + step; gy += step) {
        ctx.save();
        ctx.translate(gx, gy);
        ctx.strokeRect(-size, -size, size * 2, size * 2);
        ctx.rotate(Math.PI / 4);
        ctx.strokeRect(-size, -size, size * 2, size * 2);
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function drawFrame() {
    ctx.clearRect(0, 0, width, height);

    // Subtle breathing Islamic geometric lattice
    const girihAlpha = 0.045 + 0.025 * Math.sin(tick * 0.008);
    drawSubtleGirih(girihAlpha);

    const maxDist = width < 640 ? 115 : 155;

    // Update positions
    if (!prefersReduced) {
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        n.x += n.vx;
        n.y += n.vy;
        if (n.x < -12) n.x = width + 12;
        if (n.x > width + 12) n.x = -12;
        if (n.y < -12) n.y = height + 12;
        if (n.y > height + 12) n.y = -12;
      }
    }

    // Dynamic connecting lines between nearby knowledge nodes
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const dx = nodes[i].x - nodes[j].x;
        const dy = nodes[i].y - nodes[j].y;
        const dist = Math.hypot(dx, dy);
        if (dist < maxDist) {
          const strength = 1 - dist / maxDist;
          const pulse = 0.72 + 0.28 * Math.sin(tick * 0.015 + nodes[i].phase);
          const alpha = strength * 0.34 * pulse;
          ctx.beginPath();
          ctx.moveTo(nodes[i].x, nodes[i].y);
          ctx.lineTo(nodes[j].x, nodes[j].y);
          ctx.strokeStyle = `rgba(168, 213, 184, ${alpha.toFixed(3)})`;
          ctx.lineWidth = 0.7 + strength * 0.8;
          ctx.stroke();
        }
      }
    }

    // Luminous nodes
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      const glow = 0.55 + 0.45 * Math.sin(tick * 0.02 + n.phase);
      const { r, g, b } = n.color;

      ctx.beginPath();
      ctx.arc(n.x, n.y, n.radius * 2.4, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(0.12 * glow).toFixed(3)})`;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(0.65 + 0.3 * glow).toFixed(3)})`;
      ctx.fill();
    }

    tick += 1;
  }

  function loop() {
    if (paused) return;
    drawFrame();
    rafId = window.requestAnimationFrame(loop);
  }

  resize();

  if (prefersReduced) {
    drawFrame();
  } else {
    rafId = window.requestAnimationFrame(loop);
  }

  let resizeTimer = null;
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      resize();
      if (prefersReduced) drawFrame();
    }, 180);
  };

  const onVisibility = () => {
    if (document.hidden) {
      paused = true;
      if (rafId) window.cancelAnimationFrame(rafId);
    } else if (!prefersReduced) {
      paused = false;
      rafId = window.requestAnimationFrame(loop);
    }
  };

  window.addEventListener('resize', onResize, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);

  return {
    destroy() {
      paused = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
    }
  };
}
