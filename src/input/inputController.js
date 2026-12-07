/**
 * Unified Keyboard + Pointer/Touch Input Controller for G0111 – Falling Blocks.
 * Implements DAS/ARR horizontal repeat and strict anti-repeat guards on rotate, hard drop, pause, and restart.
 */

const DAS_MS = 165;
const ARR_MS = 48;

export class InputController {
  constructor({ onAction, isGameActive, isModalOpen, onUnlockAudio }) {
    this.onAction = onAction;
    this.isGameActive = isGameActive;
    this.isModalOpen = isModalOpen;
    this.onUnlockAudio = onUnlockAudio;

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

  attach(controlButtons = []) {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);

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

    if (key === 'h' && !this.isModalOpen() && this.isGameActive()) {
      if (e.repeat) return;
      e.preventDefault();
      this.onAction('hint');
      return;
    }

    if (this.isModalOpen() || !this.isGameActive()) return;

    if (key === 'arrowleft' || key === 'a') {
      e.preventDefault();
      if (e.repeat) return;
      this.heldDir = -1;
      this.dasTimerMs = 0;
      this.arrTimerMs = 0;
      this.onAction('left');
      return;
    }

    if (key === 'arrowright' || key === 'd') {
      e.preventDefault();
      if (e.repeat) return;
      this.heldDir = 1;
      this.dasTimerMs = 0;
      this.arrTimerMs = 0;
      this.onAction('right');
      return;
    }

    if (key === 'arrowdown' || key === 's') {
      e.preventDefault();
      if (!this.softDropHeld) {
        this.softDropHeld = true;
        this.onAction('softDropStart');
      }
      return;
    }

    if (key === 'arrowup' || key === 'w') {
      e.preventDefault();
      if (e.repeat) return;
      this.onAction('rotate');
      return;
    }

    if (key === 'z' || key === 'q') {
      e.preventDefault();
      if (e.repeat) return;
      this.onAction('rotateCCW');
      return;
    }

    if (key === 'x') {
      e.preventDefault();
      if (e.repeat) return;
      this.onAction('rotate180');
      return;
    }

    if (key === 'c' || e.key === 'Shift') {
      e.preventDefault();
      if (e.repeat) return;
      this.onAction('hold');
      return;
    }

    if (e.code === 'Space' || key === ' ') {
      e.preventDefault();
      if (e.repeat) return;
      this.onAction('hardDrop');
    }
  }

  handleKeyUp(e) {
    const key = e.key.toLowerCase();
    if ((key === 'arrowleft' || key === 'a') && this.heldDir === -1) {
      this.heldDir = null;
    } else if ((key === 'arrowright' || key === 'd') && this.heldDir === 1) {
      this.heldDir = null;
    } else if (key === 'arrowdown' || key === 's') {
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
