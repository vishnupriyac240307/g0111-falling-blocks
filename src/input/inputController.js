/**
 * Unified Keyboard + Pointer/Touch Input Controller for G0111 – Falling Blocks.
 * Implements DAS/ARR horizontal repeat and strict anti-repeat guards on rotate, hard drop, pause, and restart.
 */

import { DEFAULT_KEY_BINDINGS } from '../engine/storage.js';

const DAS_MS = 165;
const ARR_MS = 48;

const SECONDARY_KEY_MAP = Object.freeze({
  a: 'left',
  d: 'right',
  s: 'down',
  w: 'rotate',
  q: 'rotateCCW',
  shift: 'hold',
});

export class InputController {
  constructor({ onAction, isGameActive, isModalOpen, onUnlockAudio }) {
    this.onAction = onAction;
    this.isGameActive = isGameActive;
    this.isModalOpen = isModalOpen;
    this.onUnlockAudio = onUnlockAudio;
    this.keyBindings = { ...DEFAULT_KEY_BINDINGS };

    this.heldDir = null; // -1 | 1 | null
    this.dasTimerMs = 0;
    this.arrTimerMs = 0;
    this.softDropHeld = false;
    this.pointerHoldTimer = null;
    this.pointerRepeatTimer = null;

    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleKeyUp = this.handleKeyUp.bind(this);
    this.handleBlur = this.handleBlur.bind(this);
  }

  setKeyBindings(bindings) {
    this.keyBindings = { ...DEFAULT_KEY_BINDINGS, ...(bindings ?? {}) };
  }

  resolveBoundAction(rawKey) {
    const key = rawKey.toLowerCase();
    for (const [action, boundKey] of Object.entries(this.keyBindings)) {
      if (boundKey === key) return action;
    }
    return SECONDARY_KEY_MAP[key] ?? null;
  }

  attach(controlButtons = [], boardCanvas = null) {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);

    if (boardCanvas) {
      this.attachCanvasGestures(boardCanvas);
    }

    for (const btn of controlButtons) {
      const action = btn.dataset.action;
      if (!action) continue;

      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.onUnlockAudio?.();
        this.triggerPointerDown(action);
      });

      const stopHold = () => this.stopPointerHold(action);
      btn.addEventListener('pointerup', stopHold);
      btn.addEventListener('pointercancel', stopHold);
      btn.addEventListener('pointerleave', stopHold);
    }
  }

  attachCanvasGestures(canvas) {
    let gesture = null;

    canvas.addEventListener('pointerdown', (e) => {
      if (!this.isGameActive() || this.isModalOpen()) return;
      this.onUnlockAudio?.();
      canvas.setPointerCapture?.(e.pointerId);
      gesture = {
        id: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        lastStepX: e.clientX,
        startTime: performance.now(),
        movedHorizontally: false,
        softDropping: false,
      };
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!gesture || gesture.id !== e.pointerId || !this.isGameActive() || this.isModalOpen()) return;
      const dxStep = e.clientX - gesture.lastStepX;
      const STEP_PX = 26;
      if (Math.abs(dxStep) >= STEP_PX) {
        const steps = Math.trunc(dxStep / STEP_PX);
        for (let i = 0; i < Math.abs(steps); i += 1) {
          this.onAction(steps < 0 ? 'left' : 'right');
        }
        gesture.lastStepX += steps * STEP_PX;
        gesture.movedHorizontally = true;
      }

      const dy = e.clientY - gesture.startY;
      if (dy > 28 && !gesture.movedHorizontally && !gesture.softDropping) {
        gesture.softDropping = true;
        this.onAction('softDropStart');
      }
    });

    const endGesture = (e) => {
      if (!gesture || gesture.id !== e.pointerId) return;
      const dt = performance.now() - gesture.startTime;
      const dxTotal = e.clientX - gesture.startX;
      const dyTotal = e.clientY - gesture.startY;

      if (gesture.softDropping) {
        this.onAction('softDropEnd');
      }

      if (this.isGameActive() && !this.isModalOpen()) {
        if (dyTotal >= 68 && dt < 260 && Math.abs(dxTotal) < 42) {
          this.onAction('hardDrop');
        } else if (dyTotal <= -48 && dt < 260 && Math.abs(dxTotal) < 42) {
          this.onAction('hold');
        } else if (Math.hypot(dxTotal, dyTotal) < 12 && dt < 240) {
          this.onAction('rotate');
        }
      }
      gesture = null;
    };

    canvas.addEventListener('pointerup', endGesture);
    canvas.addEventListener('pointercancel', endGesture);
  }

  triggerPointerDown(action) {
    if (action === 'pause') {
      this.onAction('pause');
      return;
    }
    if (action === 'restart') {
      this.onAction('restart');
      return;
    }
    if (!this.isGameActive() || this.isModalOpen()) return;

    if (action === 'left' || action === 'right') {
      this.clearPointerHold();
      this.onAction(action);
      this.pointerHoldTimer = window.setTimeout(() => {
        this.pointerRepeatTimer = window.setInterval(() => {
          if (this.isGameActive() && !this.isModalOpen()) {
            this.onAction(action);
          }
        }, 60);
      }, DAS_MS);
    } else if (action === 'down') {
      this.softDropHeld = true;
      this.onAction('softDropStart');
    } else if (action === 'rotate') {
      this.onAction('rotate');
    } else if (action === 'rotateCCW') {
      this.onAction('rotateCCW');
    } else if (action === 'hold') {
      this.onAction('hold');
    } else if (action === 'drop') {
      this.onAction('hardDrop');
    }
  }

  stopPointerHold(action) {
    if (action === 'left' || action === 'right') {
      this.clearPointerHold();
    } else if (action === 'down') {
      this.softDropHeld = false;
      this.onAction('softDropEnd');
    }
  }

  clearPointerHold() {
    if (this.pointerHoldTimer) {
      clearTimeout(this.pointerHoldTimer);
      this.pointerHoldTimer = null;
    }
    if (this.pointerRepeatTimer) {
      clearInterval(this.pointerRepeatTimer);
      this.pointerRepeatTimer = null;
    }
  }

  handleKeyDown(e) {
    this.onUnlockAudio?.();
    const key = e.key.toLowerCase();

    // Pause / Escape handling
    if (key === 'p' || key === 'escape') {
      if (e.repeat) return;
      if (key === 'p' && document.getElementById('pause-dialog')?.open) {
        e.preventDefault();
        this.onAction('pause');
        return;
      }
      if (this.isModalOpen()) return; // Native <dialog> handles Escape when open
      if (this.isGameActive() || key === 'p') {
        e.preventDefault();
        this.onAction('pause');
      }
      return;
    }

    if (key === 'r' && !this.isModalOpen()) {
      if (e.repeat) return;
      e.preventDefault();
      this.onAction('restart');
      return;
    }

    if (this.isModalOpen() || !this.isGameActive()) return;

    const boundAction = this.resolveBoundAction(e.code === 'Space' ? ' ' : e.key);
    if (!boundAction) return;

    if (boundAction === 'hint') {
      if (e.repeat) return;
      e.preventDefault();
      this.onAction('hint');
      return;
    }

    if (boundAction === 'left') {
      e.preventDefault();
      if (e.repeat) return;
      this.heldDir = -1;
      this.dasTimerMs = 0;
      this.arrTimerMs = 0;
      this.onAction('left');
      return;
    }

    if (boundAction === 'right') {
      e.preventDefault();
      if (e.repeat) return;
      this.heldDir = 1;
      this.dasTimerMs = 0;
      this.arrTimerMs = 0;
      this.onAction('right');
      return;
    }

    if (boundAction === 'down') {
      e.preventDefault();
      if (!this.softDropHeld) {
        this.softDropHeld = true;
        this.onAction('softDropStart');
      }
      return;
    }

    if (e.repeat) return;
    e.preventDefault();
    this.onAction(boundAction);
  }

  handleKeyUp(e) {
    const boundAction = this.resolveBoundAction(e.code === 'Space' ? ' ' : e.key);
    if (boundAction === 'left' && this.heldDir === -1) {
      this.heldDir = null;
    } else if (boundAction === 'right' && this.heldDir === 1) {
      this.heldDir = null;
    } else if (boundAction === 'down') {
      this.softDropHeld = false;
      this.onAction('softDropEnd');
    }
  }

  handleBlur() {
    this.heldDir = null;
    this.softDropHeld = false;
    this.clearPointerHold();
    this.onAction('softDropEnd');
  }

  update(dtMs) {
    if (this.heldDir === null || !this.isGameActive() || this.isModalOpen()) return;
    this.dasTimerMs += dtMs;
    if (this.dasTimerMs < DAS_MS) return;

    this.arrTimerMs += dtMs;
    while (this.arrTimerMs >= ARR_MS) {
      this.arrTimerMs -= ARR_MS;
      this.onAction(this.heldDir < 0 ? 'left' : 'right');
    }
  }
}
