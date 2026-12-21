// Smooth canvas confetti animation for streak milestones & perfect days
let animFrame = null;

export function launchConfetti(durationMs = 2400) {
  const canvas = document.getElementById('confetti-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const W = window.innerWidth;
  const H = window.innerHeight;
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const colors = ['#0F766E', '#14B8A6', '#2DD4BF', '#F59E0B', '#EC4899', '#6366F1', '#10B981'];
  const pieces = Array.from({ length: 110 }, () => ({
    x: W * 0.5 + (Math.random() - 0.5) * W * 0.5,
    y: H * 0.35 + (Math.random() - 0.5) * 60,
    vx: (Math.random() - 0.5) * 10,
    vy: -(Math.random() * 10 + 4),
    size: Math.random() * 7 + 5,
    color: colors[Math.floor(Math.random() * colors.length)],
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 0.25,
    alpha: 1
  }));

  const start = performance.now();
  if (animFrame) cancelAnimationFrame(animFrame);

  function frame(now) {
    const elapsed = now - start;
    ctx.clearRect(0, 0, W, H);
    for (const p of pieces) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.26;
      p.rot += p.vrot;
      if (elapsed > durationMs - 600) {
        p.alpha = Math.max(0, 1 - (elapsed - (durationMs - 600)) / 600);
      }
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    }
    if (elapsed < durationMs) {
      animFrame = requestAnimationFrame(frame);
    } else {
      ctx.clearRect(0, 0, W, H);
      animFrame = null;
    }
  }
  animFrame = requestAnimationFrame(frame);
}
