import {
  BUFFER_ROWS,
  COLS,
  PIECE_STYLES,
  SPECIAL_TYPES,
  VISIBLE_ROWS,
} from '../engine/constants.js';
import { getMatrixForRotation } from '../engine/pieces.js';

/**
 * Canvas Renderer for G0111 – Falling Blocks.
 * Draws the playfield, level-specific animated arenas, distinctive glowing blocks,
 * ghost preview, restricted zone lasers, next-piece preview, and menu starfield.
 */
export class CanvasRenderer {
  constructor({ boardCanvas, nextCanvas, queueCanvases = [], holdCanvas = null, bgCanvas, effects }) {
    this.boardCanvas = boardCanvas;
    this.nextCanvas = nextCanvas;
    this.queueCanvases = queueCanvases.filter(Boolean);
    this.holdCanvas = holdCanvas;
    this.bgCanvas = bgCanvas;
    this.effects = effects;

    this.boardCtx = boardCanvas.getContext('2d');
    this.nextCtx = nextCanvas.getContext('2d');
    this.queueCtxs = this.queueCanvases.map((c) => c.getContext('2d'));
    this.holdCtx = holdCanvas ? holdCanvas.getContext('2d') : null;
    this.bgCtx = bgCanvas ? bgCanvas.getContext('2d') : null;

    this.cellSize = 30;
    this.boardWidth = COLS * this.cellSize;
    this.boardHeight = VISIBLE_ROWS * this.cellSize;
    this.timeSec = 0;
    this.showGhost = true;
    this.visualTheme = null;

    this.bgStars = Array.from({ length: 55 }, () => ({
      x: Math.random(),
      y: Math.random(),
      speed: 0.02 + Math.random() * 0.06,
      r: 0.8 + Math.random() * 1.8,
      hue: [190, 220, 280, 330][Math.floor(Math.random() * 4)],
    }));

    this.resize();
  }

  setVisualTheme(theme) {
    this.visualTheme = theme;
    const hues = theme?.canvas?.starHues ?? [190, 220, 280, 330];
    this.bgStars.forEach((star, i) => {
      star.hue = hues[i % hues.length];
    });
  }

  setShowGhost(enabled) {
    this.showGhost = Boolean(enabled);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    // Logical CSS size for board — keep strict 10x20 fit so bottom rows never clip
    const cssW = this.boardCanvas.clientWidth || 300;
    const cssH = this.boardCanvas.clientHeight || 600;
    this.cellSize = Math.min(cssW / COLS, cssH / VISIBLE_ROWS);
    this.boardWidth = this.cellSize * COLS;
    this.boardHeight = this.cellSize * VISIBLE_ROWS;
    this.lastCssW = cssW;
    this.lastCssH = cssH;

    this.boardCanvas.width = Math.round(cssW * dpr);
    this.boardCanvas.height = Math.round(cssH * dpr);
    this.boardCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Next piece + queue + hold preview canvases
    this.sizePreviewCanvas(this.nextCanvas, this.nextCtx, 112, 88, dpr);
    this.queueCanvases.forEach((canvas, idx) => {
      this.sizePreviewCanvas(canvas, this.queueCtxs[idx], 76, 56, dpr);
    });
    if (this.holdCanvas && this.holdCtx) {
      this.sizePreviewCanvas(this.holdCanvas, this.holdCtx, 96, 70, dpr);
    }

    // Background ambient canvas
    if (this.bgCanvas && this.bgCtx) {
      const bw = window.innerWidth;
      const bh = window.innerHeight;
      this.bgCanvas.width = Math.round(bw * dpr);
      this.bgCanvas.height = Math.round(bh * dpr);
      this.bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  sizePreviewCanvas(canvas, ctx, fallbackW, fallbackH, dpr) {
    const w = canvas.clientWidth || fallbackW;
    const h = canvas.clientHeight || fallbackH;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  renderAmbientBackground(dtMs, activeTheme = 'neon', reducedMotion = false) {
    if (!this.bgCanvas || !this.bgCtx) return;
    const ctx = this.bgCtx;
    const w = window.innerWidth;
    const h = window.innerHeight;

    ctx.clearRect(0, 0, w, h);

    // Theme-aware ambient radial backdrop
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.35, 30, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    const vars = this.visualTheme?.cssVars;
    if (vars && this.visualTheme?.id !== 'neon-void') {
      grad.addColorStop(0, vars['--bg-navy']);
      grad.addColorStop(0.65, vars['--bg-void']);
      grad.addColorStop(1, '#020309');
    } else if (activeTheme === 'storm' || activeTheme === 'apex') {
      grad.addColorStop(0, '#1a0b36');
      grad.addColorStop(0.55, '#090d26');
      grad.addColorStop(1, '#040611');
    } else if (activeTheme === 'chaos' || activeTheme === 'reactor') {
      grad.addColorStop(0, '#1d0a28');
      grad.addColorStop(0.55, '#0a0f28');
      grad.addColorStop(1, '#040611');
    } else if (activeTheme === 'prism') {
      grad.addColorStop(0, '#0a2536');
      grad.addColorStop(0.55, '#08102b');
      grad.addColorStop(1, '#030612');
    } else {
      grad.addColorStop(0, '#0e1942');
      grad.addColorStop(0.6, '#070b20');
      grad.addColorStop(1, '#03050e');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const step = reducedMotion ? 0 : dtMs / 1000;
    for (const star of this.bgStars) {
      star.y = (star.y + star.speed * step) % 1;
      const px = star.x * w;
      const py = star.y * h;
      ctx.fillStyle = `hsla(${star.hue}, 95%, 68%, 0.42)`;
      ctx.beginPath();
      ctx.arc(px, py, star.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  renderGame(engine, dtMs, reducedMotion = false, hintTarget = null) {
    // Auto-reflow if canvas CSS dimensions changed (e.g. viewport resize or view switch)
    const curW = this.boardCanvas.clientWidth;
    const curH = this.boardCanvas.clientHeight;
    if (curW > 0 && curH > 0 && (curW !== this.lastCssW || curH !== this.lastCssH)) {
      this.resize();
    }

    this.timeSec += dtMs / 1000;
    const ctx = this.boardCtx;
    const w = this.boardWidth;
    const h = this.boardHeight;
    const cell = this.cellSize;

    ctx.save();
    ctx.clearRect(0, 0, w, h);

    const shake = this.effects.getShakeOffset();
    ctx.translate(shake.dx, shake.dy);

    // 1. Level-specific Arena Backdrop
    this.drawArenaBackdrop(ctx, w, h, cell, engine, reducedMotion);

    // 2. Danger Top-Boundary Warning Zone
    this.drawDangerLine(ctx, w, cell, engine.getDangerLevel());

    // 3. Restricted Placement Zone Warnings / Active Lasers (Levels 3 & 4)
    this.drawRestrictedZones(ctx, h, cell, engine.restrictedState);

    // 4. Settled Grid Blocks
    for (let r = BUFFER_ROWS; r < BUFFER_ROWS + VISIBLE_ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const cellData = engine.grid[r][c];
        if (!cellData) continue;
        const vy = (r - BUFFER_ROWS) * cell;
        const vx = c * cell;
        this.drawStyledBlock(ctx, vx, vy, cell, cellData.type, {
          rainbowLocked: cellData.rainbowLocked,
        });
      }
    }

    // 5. Stage Hint Target Overlay (when requested)
    if (hintTarget && engine.status === 'playing') {
      this.drawHintTarget(ctx, h, cell, hintTarget);
    }

    // 6. Ghost Piece
    if (this.showGhost && engine.activePiece && engine.status === 'playing') {
      const ghostY = engine.getGhostY();
      if (ghostY !== engine.activePiece.y) {
        this.drawPiece(ctx, engine.activePiece, ghostY, cell, { ghost: true });
      }
    }

    // 6. Active Falling Piece
    if (engine.activePiece) {
      this.drawPiece(ctx, engine.activePiece, engine.activePiece.y, cell, { ghost: false });
    }

    // 7. Particles, Bolts, Shockwaves & Score Popups
    this.effects.render(ctx);

    ctx.restore();

    // 8. Next Queue & Hold Previews
    const queue = engine.nextQueue?.length ? engine.nextQueue : [engine.nextType];
    this.renderPiecePreview(this.nextCanvas, this.nextCtx, queue[0], { maxCell: 22 });
    this.queueCanvases.forEach((canvas, idx) => {
      this.renderPiecePreview(canvas, this.queueCtxs[idx], queue[idx + 1] ?? null, {
        maxCell: 15,
      });
    });
    if (this.holdCanvas && this.holdCtx) {
      this.renderPiecePreview(this.holdCanvas, this.holdCtx, engine.holdType, {
        maxCell: 18,
        dimmed: !engine.canHold,
      });
    }
  }

  drawArenaBackdrop(ctx, w, h, cell, engine, reducedMotion) {
    const theme = engine.levelConfig.theme;

    // Dark arena fill (theme-aware)
    ctx.fillStyle = this.visualTheme?.canvas?.boardBg ?? '#060b1d';
    ctx.fillRect(0, 0, w, h);

    // Level-specific animated elements
    if (theme === 'training') {
      // Clean subtle calibration pulse
      const glow = ctx.createLinearGradient(0, 0, 0, h);
      glow.addColorStop(0, 'rgba(0, 240, 255, 0.06)');
      glow.addColorStop(1, 'rgba(41, 121, 255, 0.08)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);
    } else if (theme === 'neon') {
      // Moving diagonal neon streaks
      ctx.save();
      const offset = reducedMotion ? 0 : (this.timeSec * 55) % 80;
      ctx.strokeStyle = 'rgba(184, 41, 255, 0.14)';
      ctx.lineWidth = 2;
      for (let y = -w; y < h + w; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y + offset);
        ctx.lineTo(w, y - w * 0.45 + offset);
        ctx.stroke();
      }
      ctx.restore();
    } else if (theme === 'chaos') {
      // High-pressure cyber grid with pulsing red-magenta scan
      const scanY = reducedMotion ? h * 0.5 : ((this.timeSec * 120) % (h + 120)) - 60;
      const scanGrad = ctx.createLinearGradient(0, scanY - 40, 0, scanY + 40);
      scanGrad.addColorStop(0, 'rgba(255, 42, 133, 0)');
      scanGrad.addColorStop(0.5, 'rgba(255, 42, 133, 0.14)');
      scanGrad.addColorStop(1, 'rgba(255, 42, 133, 0)');
      ctx.fillStyle = scanGrad;
      ctx.fillRect(0, scanY - 40, w, 80);
    } else if (theme === 'reactor') {
      // Warm amber reactor core glow
      const pulse = reducedMotion ? 0.14 : 0.1 + 0.06 * Math.sin(this.timeSec * 3);
      const rGrad = ctx.createRadialGradient(w * 0.5, h * 0.8, 12, w * 0.5, h * 0.75, w * 0.85);
      rGrad.addColorStop(0, `rgba(255, 123, 0, ${pulse})`);
      rGrad.addColorStop(0.7, 'rgba(255, 230, 0, 0.04)');
      rGrad.addColorStop(1, 'rgba(5, 8, 22, 0)');
      ctx.fillStyle = rGrad;
      ctx.fillRect(0, 0, w, h);
    } else if (theme === 'prism') {
      // Shifting rainbow prism spectrum band
      const hue = reducedMotion ? 180 : (this.timeSec * 40) % 360;
      const pGrad = ctx.createLinearGradient(0, 0, w, h);
      pGrad.addColorStop(0, `hsla(${hue}, 90%, 55%, 0.09)`);
      pGrad.addColorStop(0.5, `hsla(${(hue + 110) % 360}, 90%, 55%, 0.07)`);
      pGrad.addColorStop(1, `hsla(${(hue + 220) % 360}, 90%, 55%, 0.09)`);
      ctx.fillStyle = pGrad;
      ctx.fillRect(0, 0, w, h);
    } else if (theme === 'storm' || theme === 'apex') {
      // Storm plasma energy core & wave glow
      const pulse = reducedMotion ? 0.16 : 0.12 + 0.08 * Math.sin(this.timeSec * 3.5);
      const stormGrad = ctx.createRadialGradient(w * 0.5, h * 0.45, 10, w * 0.5, h * 0.45, w * 0.9);
      stormGrad.addColorStop(0, theme === 'apex' ? `rgba(255, 230, 0, ${pulse * 0.85})` : `rgba(184, 41, 255, ${pulse})`);
      stormGrad.addColorStop(0.6, 'rgba(184, 41, 255, 0.09)');
      stormGrad.addColorStop(1, 'rgba(5, 8, 22, 0)');
      ctx.fillStyle = stormGrad;
      ctx.fillRect(0, 0, w, h);

      if (engine.stormState.phaseName === 'HYPER GALE' && !reducedMotion) {
        ctx.fillStyle = 'rgba(255, 230, 0, 0.05)';
        ctx.fillRect(0, 0, w, h);
      }
    }

    // Glowing Grid Lines (respect custom visual theme accent when active)
    const customBorder = this.visualTheme?.id && this.visualTheme.id !== 'neon-void'
      ? this.visualTheme.cssVars['--border-subtle']
      : null;
    const gridColor =
      customBorder ??
      (theme === 'chaos'
        ? 'rgba(255, 42, 133, 0.14)'
        : theme === 'reactor'
          ? 'rgba(255, 123, 0, 0.15)'
          : theme === 'prism'
            ? 'rgba(0, 255, 170, 0.14)'
            : theme === 'storm' || theme === 'apex'
              ? 'rgba(184, 41, 255, 0.18)'
              : 'rgba(0, 240, 255, 0.12)');

    ctx.strokeStyle = gridColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 1; c < COLS; c += 1) {
      const x = Math.round(c * cell) + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let r = 1; r < VISIBLE_ROWS; r += 1) {
      const y = Math.round(r * cell) + 0.5;
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();

    // Speed Surge border aura
    if (engine.surgeState.active) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 123, 0, 0.75)';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, w - 4, h - 4);
      ctx.restore();
    }
  }

  drawDangerLine(ctx, w, cell, dangerLevel) {
    const lineY = cell * 2;
    ctx.save();
    const pulse = dangerLevel === 2 ? 0.55 + 0.35 * Math.sin(this.timeSec * 8) : dangerLevel === 1 ? 0.4 : 0.18;
    ctx.strokeStyle = `rgba(255, 42, 133, ${pulse})`;
    ctx.lineWidth = dangerLevel === 2 ? 2 : 1;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(0, lineY);
    ctx.lineTo(w, lineY);
    ctx.stroke();
    ctx.restore();
  }

  drawRestrictedZones(ctx, h, cell, restrictedState) {
    if (restrictedState.phase === 'idle' || restrictedState.columns.length === 0) return;
    ctx.save();
    const isWarning = restrictedState.phase === 'warning';
    const blink = 0.4 + 0.4 * Math.sin(this.timeSec * 12);

    for (const col of restrictedState.columns) {
      const x = col * cell;
      if (isWarning) {
        ctx.fillStyle = `rgba(255, 123, 0, ${0.14 * blink + 0.08})`;
        ctx.fillRect(x, 0, cell, h);
        ctx.strokeStyle = 'rgba(255, 230, 0, 0.7)';
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 1, 1, cell - 2, h - 2);
      } else {
        ctx.fillStyle = 'rgba(255, 42, 133, 0.16)';
        ctx.fillRect(x, 0, cell, h);
        // Vertical laser wall
        ctx.strokeStyle = 'rgba(255, 42, 133, 0.9)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, 1, cell - 2, h - 2);

        // Diagonal hazard stripes along restricted column
        ctx.strokeStyle = 'rgba(255, 123, 0, 0.25)';
        ctx.beginPath();
        for (let y = -cell; y < h; y += cell) {
          ctx.moveTo(x + 2, y + 4);
          ctx.lineTo(x + cell - 2, y + cell - 4);
        }
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawHintTarget(ctx, h, cell, hintTarget) {
    const pulse = 0.55 + 0.35 * Math.sin(this.timeSec * 7);
    ctx.save();

    if (hintTarget.kind === 'column') {
      const x = hintTarget.col * cell;
      ctx.fillStyle = `rgba(0, 245, 255, ${0.14 * pulse})`;
      ctx.fillRect(x, 0, cell, h);
      ctx.strokeStyle = `rgba(255, 230, 0, ${0.85 * pulse})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(x + 1.5, 1.5, cell - 3, h - 3);
    } else if (hintTarget.cells?.length) {
      for (const pt of hintTarget.cells) {
        if (pt.row < BUFFER_ROWS) continue;
        const vx = pt.col * cell;
        const vy = (pt.row - BUFFER_ROWS) * cell;
        const isBlast = hintTarget.kind === 'blast';
        ctx.fillStyle = isBlast
          ? `rgba(255, 123, 0, ${0.22 * pulse})`
          : `rgba(255, 230, 0, ${0.2 * pulse})`;
        ctx.fillRect(vx + 2, vy + 2, cell - 4, cell - 4);
        ctx.strokeStyle = isBlast ? '#ff9500' : '#ffe600';
        ctx.globalAlpha = 0.9 * pulse;
        ctx.lineWidth = 2;
        ctx.strokeRect(vx + 2, vy + 2, cell - 4, cell - 4);
      }
    }

    // Draw crisp top-of-column target beacon + rotation badge
    if (typeof hintTarget.col === 'number') {
      const targetCenterX = (hintTarget.col + 0.5) * cell;
      const badgeLabel =
        hintTarget.kind === 'column'
          ? `ZAP C${hintTarget.col + 1}`
          : hintTarget.kind === 'blast'
            ? `BLAST C${hintTarget.col + 1}`
            : hintTarget.rotDelta > 0
              ? `C${hintTarget.col + 1} · ↻${hintTarget.rotDelta}×`
              : `C${hintTarget.col + 1}`;

      ctx.globalAlpha = 0.95;
      ctx.font = '700 10px "JetBrains Mono", monospace';
      const padX = 6;
      const pillW = ctx.measureText(badgeLabel).width + padX * 2;
      const pillH = 17;
      const pillX = Math.max(4, Math.min(this.boardWidth - pillW - 4, targetCenterX - pillW / 2));
      const pillY = 6;

      ctx.fillStyle = 'rgba(5, 8, 22, 0.92)';
      ctx.strokeStyle = '#ffe600';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.roundRect(pillX, pillY, pillW, pillH, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffe600';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeLabel, pillX + pillW / 2, pillY + pillH / 2 + 0.5);

      const bob = Math.sin(this.timeSec * 8) * 2;
      ctx.beginPath();
      ctx.moveTo(targetCenterX - 5, pillY + pillH + 3 + bob);
      ctx.lineTo(targetCenterX + 5, pillY + pillH + 3 + bob);
      ctx.lineTo(targetCenterX, pillY + pillH + 9 + bob);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  drawPiece(ctx, piece, gridY, cell, { ghost = false }) {
    const { matrix, x, type } = piece;
    for (let r = 0; r < matrix.length; r += 1) {
      for (let c = 0; c < matrix[r].length; c += 1) {
        if (!matrix[r][c]) continue;
        const boardRow = gridY + r;
        if (boardRow < BUFFER_ROWS) continue;
        const vx = (x + c) * cell;
        const vy = (boardRow - BUFFER_ROWS) * cell;
        if (ghost) {
          this.drawGhostCell(ctx, vx, vy, cell, type);
        } else {
          this.drawStyledBlock(ctx, vx, vy, cell, type, { active: true });
        }
      }
    }
  }

  drawGhostCell(ctx, x, y, size, type) {
    const style = PIECE_STYLES[type] ?? PIECE_STYLES.I;
    const pad = 2;
    ctx.save();
    ctx.strokeStyle = style.color;
    ctx.globalAlpha = 0.42;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(x + pad, y + pad, size - pad * 2, size - pad * 2);
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = style.color;
    ctx.fillRect(x + pad, y + pad, size - pad * 2, size - pad * 2);
    ctx.restore();
  }

  drawStyledBlock(ctx, x, y, size, type, opts = {}) {
    const style = PIECE_STYLES[type] ?? PIECE_STYLES.I;
    const pad = 1.5;
    const bx = x + pad;
    const by = y + pad;
    const bw = size - pad * 2;
    const bh = size - pad * 2;

    ctx.save();

    // Dynamic color for Rainbow block
    let fillMain = style.color;
    let fillDark = style.dark;
    if (type === SPECIAL_TYPES.RAINBOW || opts.rainbowLocked) {
      const hue = (this.timeSec * 150 + x + y) % 360;
      fillMain = `hsl(${hue}, 95%, 60%)`;
      fillDark = `hsl(${(hue + 45) % 360}, 85%, 26%)`;
    }

    // Outer neon glow for active/special blocks
    if (opts.active || type === SPECIAL_TYPES.BOMB || type === SPECIAL_TYPES.LIGHTNING || type === SPECIAL_TYPES.RAINBOW) {
      ctx.shadowColor = style.glow;
      ctx.shadowBlur = type === SPECIAL_TYPES.BOMB || type === SPECIAL_TYPES.LIGHTNING ? 12 : 7;
    }

    // Main beveled fill
    const grad = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
    grad.addColorStop(0, fillMain);
    grad.addColorStop(1, fillDark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 4);
    ctx.fill();

    // Crisp specular edge
    ctx.shadowBlur = 0;
    ctx.strokeStyle = style.light;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);

    // Distinctive Inner Geometric Pattern / Emblem
    const cx = x + size / 2;
    const cy = y + size / 2;
    ctx.globalAlpha = 0.92;

    if (type === SPECIAL_TYPES.BOMB) {
      const pulse = 0.78 + 0.22 * Math.sin(this.timeSec * 9);
      ctx.fillStyle = '#ffe600';
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.24 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.34, 0, Math.PI * 2);
      ctx.stroke();
    } else if (type === SPECIAL_TYPES.LIGHTNING) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(cx + size * 0.08, cy - size * 0.32);
      ctx.lineTo(cx - size * 0.16, cy + size * 0.02);
      ctx.lineTo(cx + size * 0.02, cy + size * 0.02);
      ctx.lineTo(cx - size * 0.08, cy + size * 0.32);
      ctx.lineTo(cx + size * 0.18, cy - size * 0.04);
      ctx.lineTo(cx, cy - size * 0.04);
      ctx.closePath();
      ctx.fill();
    } else if (type === SPECIAL_TYPES.RAINBOW || opts.rainbowLocked) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx, cy - size * 0.28);
      ctx.lineTo(cx + size * 0.26, cy);
      ctx.lineTo(cx, cy + size * 0.28);
      ctx.lineTo(cx - size * 0.26, cy);
      ctx.closePath();
      ctx.stroke();
    } else if (type === SPECIAL_TYPES.HEAVY) {
      ctx.strokeStyle = '#ffe600';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - size * 0.22, cy - size * 0.1);
      ctx.lineTo(cx, cy + size * 0.12);
      ctx.lineTo(cx + size * 0.22, cy - size * 0.1);
      ctx.stroke();
    } else if (type === SPECIAL_TYPES.OBSTACLE) {
      // Steel armored cross-lock
      ctx.strokeStyle = '#ff2a85';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bx + 4, by + 4);
      ctx.lineTo(bx + bw - 4, by + bh - 4);
      ctx.moveTo(bx + bw - 4, by + 4);
      ctx.lineTo(bx + 4, by + bh - 4);
      ctx.stroke();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(bx + 3, by + 3, bw - 6, bh - 6);
    } else {
      // Subtle geometric inner facet for standard blocks
      ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
      ctx.fillRect(bx + 4, by + 4, bw - 8, Math.max(3, bh * 0.22));
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 4, by + 4, bw - 8, bh - 8);
    }

    ctx.restore();
  }

  renderPiecePreview(canvas, ctx, pieceType, { maxCell = 22, dimmed = false } = {}) {
    const w = canvas.clientWidth || 100;
    const h = canvas.clientHeight || 76;
    ctx.clearRect(0, 0, w, h);

    if (!pieceType) return;
    const matrix = getMatrixForRotation(pieceType, 0);

    let minR = matrix.length;
    let maxR = -1;
    let minC = matrix[0].length;
    let maxC = -1;
    for (let r = 0; r < matrix.length; r += 1) {
      for (let c = 0; c < matrix[r].length; c += 1) {
        if (matrix[r][c]) {
          minR = Math.min(minR, r);
          maxR = Math.max(maxR, r);
          minC = Math.min(minC, c);
          maxC = Math.max(maxC, c);
        }
      }
    }

    const spanC = maxC - minC + 1;
    const spanR = maxR - minR + 1;
    const cell = Math.min(
      maxCell,
      Math.floor((w - 14) / Math.max(spanC, 2)),
      Math.floor((h - 14) / Math.max(spanR, 2)),
    );
    const offsetX = (w - spanC * cell) / 2;
    const offsetY = (h - spanR * cell) / 2;

    ctx.save();
    if (dimmed) ctx.globalAlpha = 0.45;
    for (let r = minR; r <= maxR; r += 1) {
      for (let c = minC; c <= maxC; c += 1) {
        if (!matrix[r][c]) continue;
        this.drawStyledBlock(
          ctx,
          offsetX + (c - minC) * cell,
          offsetY + (r - minR) * cell,
          cell,
          pieceType,
          { active: !dimmed },
        );
      }
    }
    ctx.restore();
  }
}
