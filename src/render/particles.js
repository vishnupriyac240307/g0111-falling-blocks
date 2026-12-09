/**
 * Visual effects manager: particles, shockwaves, lightning bolts, row flashes, and score popups.
 */

export class EffectsManager {
  constructor() {
    this.particles = [];
    this.shockwaves = [];
    this.bolts = [];
    this.rowFlashes = [];
    this.cellFlashes = [];
    this.dropTrails = [];
    this.popups = [];
    this.shakeMs = 0;
    this.shakeIntensity = 0;
    this.reducedMotion = false;
  }

  setReducedMotion(enabled) {
    this.reducedMotion = Boolean(enabled);
  }

  clear() {
    this.particles = [];
    this.shockwaves = [];
    this.bolts = [];
    this.rowFlashes = [];
    this.cellFlashes = [];
    this.dropTrails = [];
    this.popups = [];
    this.shakeMs = 0;
    this.shakeIntensity = 0;
  }

  triggerShake(intensity = 6, durationMs = 220) {
    if (this.reducedMotion) return;
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeMs = Math.max(this.shakeMs, durationMs);
  }

  spawnCellBurst(x, y, color, count = 8, speed = 170) {
    const actualCount = this.reducedMotion ? Math.min(3, count) : count;
    for (let i = 0; i < actualCount; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const mag = (0.35 + Math.random() * 0.85) * speed;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * mag,
        vy: Math.sin(angle) * mag - 45,
        size: 2.5 + Math.random() * 4,
        color,
        life: 0,
        maxLife: 380 + Math.random() * 320,
        gravity: 360,
      });
    }
  }

  spawnRowSweep(y, width, height, color = '#00f0ff') {
    this.rowFlashes.push({
      y,
      width,
      height,
      color,
      life: 0,
      maxLife: 280,
    });
  }

  spawnShockwave(x, y, maxRadius, color = '#ff4d2e') {
    if (this.reducedMotion) return;
    this.shockwaves.push({
      x,
      y,
      maxRadius,
      color,
      life: 0,
      maxLife: 360,
    });
  }

  spawnLightningBolt(x, height, color = '#00f5ff') {
    const segments = [];
    const steps = 14;
    const stepY = height / steps;
    let curX = x;
    for (let i = 0; i <= steps; i += 1) {
      const jitter = i === 0 || i === steps ? 0 : (Math.random() - 0.5) * 18;
      curX = x + jitter;
      segments.push({ x: curX, y: i * stepY });
    }
    this.bolts.push({
      x,
      segments,
      color,
      life: 0,
      maxLife: 320,
    });
  }

  spawnDropTrail(x, startY, endY, matrix, cellSize, offsetRows, color = '#00f0ff') {
    if (this.reducedMotion || !matrix || endY <= startY) return;
    const cols = new Set();
    for (let r = 0; r < matrix.length; r += 1) {
      for (let c = 0; c < matrix[r].length; c += 1) {
        if (matrix[r][c]) cols.add(x + c);
      }
    }
    const topPx = Math.max(0, (startY - offsetRows) * cellSize);
    const botPx = Math.max(topPx, (endY - offsetRows + 1) * cellSize);
    for (const col of cols) {
      this.dropTrails.push({
        x: col * cellSize,
        y: topPx,
        width: cellSize,
        height: botPx - topPx,
        color,
        life: 0,
        maxLife: 210,
      });
    }
  }

  spawnLandingFlash(cells, cellSize, offsetRows) {
    if (this.reducedMotion || !cells?.length) return;
    for (const c of cells) {
      if (c.row < offsetRows) continue;
      this.cellFlashes.push({
        x: c.col * cellSize,
        y: (c.row - offsetRows) * cellSize,
        size: cellSize,
        life: 0,
        maxLife: 160,
      });
    }
  }

  spawnPopup(x, y, text, color = '#ffe600', scale = 1) {
    this.popups.push({
      x,
      y,
      text,
      color,
      scale,
      life: 0,
      maxLife: 950,
    });
  }

  spawnFirework(width, height) {
    const colors = ['#00f0ff', '#ff2a85', '#ffe600', '#b829ff', '#00ffaa', '#ff7b00'];
    const cx = width * (0.15 + Math.random() * 0.7);
    const cy = height * (0.15 + Math.random() * 0.5);
    const color = colors[Math.floor(Math.random() * colors.length)];
    this.spawnCellBurst(cx, cy, color, 26, 240);
    this.spawnShockwave(cx, cy, 85, color);
  }

  update(dtMs) {
    const dtSec = dtMs / 1000;

    if (this.shakeMs > 0) {
      this.shakeMs = Math.max(0, this.shakeMs - dtMs);
      if (this.shakeMs === 0) this.shakeIntensity = 0;
    }

    this.particles = this.particles.filter((p) => {
      p.life += dtMs;
      p.vy += p.gravity * dtSec;
      p.x += p.vx * dtSec;
      p.y += p.vy * dtSec;
      return p.life < p.maxLife;
    });

    this.shockwaves = this.shockwaves.filter((s) => {
      s.life += dtMs;
      return s.life < s.maxLife;
    });

    this.bolts = this.bolts.filter((b) => {
      b.life += dtMs;
      return b.life < b.maxLife;
    });

    this.rowFlashes = this.rowFlashes.filter((f) => {
      f.life += dtMs;
      return f.life < f.maxLife;
    });

    this.cellFlashes = this.cellFlashes.filter((cf) => {
      cf.life += dtMs;
      return cf.life < cf.maxLife;
    });

    this.dropTrails = this.dropTrails.filter((tr) => {
      tr.life += dtMs;
      return tr.life < tr.maxLife;
    });

    this.popups = this.popups.filter((pop) => {
      pop.life += dtMs;
      pop.y -= 38 * dtSec;
      return pop.life < pop.maxLife;
    });
  }

  getShakeOffset() {
    if (this.shakeMs <= 0 || this.reducedMotion) return { dx: 0, dy: 0 };
    const decay = this.shakeMs / 240;
    const amp = this.shakeIntensity * Math.min(1, decay);
    return {
      dx: (Math.random() * 2 - 1) * amp,
      dy: (Math.random() * 2 - 1) * amp,
    };
  }

  render(ctx) {
    // Row Clear Flashes
    for (const f of this.rowFlashes) {
      const progress = f.life / f.maxLife;
      const alpha = 1 - progress;
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      const grad = ctx.createLinearGradient(0, f.y, f.width, f.y);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.5, f.color);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, f.y, f.width, f.height);
      ctx.restore();
    }

    // Shockwaves
    for (const s of this.shockwaves) {
      const p = s.life / s.maxLife;
      const radius = 10 + s.maxRadius * p;
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.9;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 4 * (1 - p) + 1;
      ctx.beginPath();
      ctx.arc(s.x, s.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Lightning Bolts
    for (const b of this.bolts) {
      const alpha = 1 - b.life / b.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(0, 245, 255, 0.22)';
      ctx.fillRect(b.x - 16, 0, 32, b.segments[b.segments.length - 1]?.y ?? 600);

      ctx.strokeStyle = '#ffffff';
      ctx.shadowColor = b.color;
      ctx.shadowBlur = 18;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      b.segments.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (const p of this.particles) {
      const alpha = 1 - p.life / p.maxLife;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 8;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      ctx.restore();
    }

    // Hard-Drop Motion Trails
    for (const tr of this.dropTrails) {
      const alpha = (1 - tr.life / tr.maxLife) * 0.35;
      ctx.save();
      ctx.globalAlpha = alpha;
      const grad = ctx.createLinearGradient(0, tr.y, 0, tr.y + tr.height);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      grad.addColorStop(1, tr.color);
      ctx.fillStyle = grad;
      ctx.fillRect(tr.x + 2, tr.y, tr.width - 4, tr.height);
      ctx.restore();
    }

    // Cell Landing Flashes
    for (const cf of this.cellFlashes) {
      const alpha = (1 - cf.life / cf.maxLife) * 0.5;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cf.x + 2, cf.y + 2, cf.size - 4, cf.size - 4);
      ctx.restore();
    }

    // Floating Score Popups
    for (const pop of this.popups) {
      const progress = pop.life / pop.maxLife;
      const alpha = progress < 0.7 ? 1 : 1 - (progress - 0.7) / 0.3;
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.font = `800 ${Math.round(15 * pop.scale)}px "Orbitron", "Space Grotesk", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(5, 8, 22, 0.9)';
      ctx.strokeText(pop.text, pop.x, pop.y);
      ctx.fillStyle = pop.color;
      ctx.shadowColor = pop.color;
      ctx.shadowBlur = 10;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }
  }
}
