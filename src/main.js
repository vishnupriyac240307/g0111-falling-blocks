import { evaluateNewAchievements } from './engine/achievements.js';
import { BUFFER_ROWS, PIECE_STYLES } from './engine/constants.js';
import { GameEngine } from './engine/gameEngine.js';
import { analyzeGameOverDebrief, computeStageHint, getLiveStageClue } from './engine/hintAdvisor.js';
import { ENDLESS_CONFIG, getLevelConfig, MAX_LEVEL } from './engine/levels.js';
import { getThemeConfig } from './engine/themes.js';
import {
  getNextResumeLevel,
  loadSaveData,
  recordCareerStats,
  recordLevelResult,
  resetAllProgress,
  saveUnlockedAchievements,
  updateSettings,
} from './engine/storage.js';
import { SoundEngine } from './audio/soundEngine.js';
import { EffectsManager } from './render/particles.js';
import { CanvasRenderer } from './render/canvasRenderer.js';
import { InputController } from './input/inputController.js';
import { UIController } from './ui/uiController.js';

/**
 * Main entry point for G0111 – Falling Blocks.
 */
class GameApp {
  constructor() {
    this.saveData = loadSaveData();
    this.engine = new GameEngine(1);
    this.sound = new SoundEngine();
    this.effects = new EffectsManager();

    this.boardCanvas = document.getElementById('board-canvas');
    this.nextCanvas = document.getElementById('next-canvas');
    this.queue2Canvas = document.getElementById('next-queue-2');
    this.queue3Canvas = document.getElementById('next-queue-3');
    this.holdCanvas = document.getElementById('hold-canvas');
    this.bgCanvas = document.getElementById('bg-canvas');

    this.renderer = new CanvasRenderer({
      boardCanvas: this.boardCanvas,
      nextCanvas: this.nextCanvas,
      queueCanvases: [this.queue2Canvas, this.queue3Canvas],
      holdCanvas: this.holdCanvas,
      bgCanvas: this.bgCanvas,
      effects: this.effects,
    });

    this.inGameView = false;
    this.victoryFireworkTimer = 0;
    this.campaignScore = 0;
    this.activeHintTarget = null;
    this.hintTargetTimerMs = 0;
    this.countdownTimerId = null;
    this.lastFrameTime = performance.now();

    this.ui = new UIController({
      onStartCampaign: () => {
        this.campaignScore = 0;
        const startLvl = getNextResumeLevel(this.saveData);
        this.prepareLevel(startLvl);
      },
      onStartEndless: () => {
        this.campaignScore = 0;
        this.prepareEndless();
      },
      onSelectLevel: (levelId) => {
        this.campaignScore = 0;
        this.prepareLevel(levelId);
      },
      onConfirmLaunchLevel: () => this.launchCurrentLevel(),
      onRestartLevel: () => this.restartCurrentLevel(),
      onNextLevel: () => this.prepareLevel(Math.min(MAX_LEVEL, this.engine.level + 1)),
      onRequestHint: () => this.triggerStageHint(),
      onSnapToHint: () => this.snapActiveToHint(),
      onToggleCoach: () => this.applySettings({ autoCoach: this.saveData.settings.autoCoach === false }),
      onTogglePause: () => this.handleInputAction('pause'),
      onResume: () => this.resumeFromPause(),
      onReturnToMenu: () => this.returnToMenu(),
      onToggleMute: () => this.toggleMute(),
      onOpenHelpDuringGame: () => this.openHelpDuringGame(),
      onOpenProfile: () => this.ui.openProfileModal(this.saveData),
      onSubDialogClosed: () => this.handleSubDialogClosed(),
      onSettingsChange: (partial) => this.applySettings(partial),
      onResetProgress: () => this.handleResetProgress(),
    });

    this.input = new InputController({
      onAction: (action) => this.handleInputAction(action),
      isGameActive: () => this.inGameView && this.engine.status === 'playing',
      isModalOpen: () => this.ui.isAnyDialogOpen(),
      onUnlockAudio: () => this.sound.ensureContext(),
    });

    const controlBtns = document.querySelectorAll('[data-action]');
    this.input.attach(controlBtns, this.boardCanvas);

    this.applySettings(this.saveData.settings, false);
    this.ui.showMenu(this.saveData);

    window.addEventListener('resize', () => this.renderer.resize());
    requestAnimationFrame((ts) => this.loop(ts));
  }

  applySettings(partial, persist = true) {
    if (persist) {
      this.saveData = updateSettings(partial);
    }
    const s = this.saveData.settings;
    this.sound.setSettings(s);
    this.input.setKeyBindings(s.keyBindings);
    this.applyTheme(s.theme);
    this.renderer.setShowGhost(s.showGhost !== false);
    this.effects.setReducedMotion(Boolean(s.reducedMotion));
    document.body.classList.toggle('crt-active', Boolean(s.crtEffect));
    this.ui.syncAudioUI(s);
    if (!this.inGameView) {
      this.ui.renderMenuData(this.saveData);
    }
  }

  checkAchievements(context = {}) {
    const { unlockedIds, newlyUnlocked } = evaluateNewAchievements(this.saveData, context);
    if (newlyUnlocked.length > 0) {
      this.saveData = saveUnlockedAchievements(unlockedIds);
      this.ui.showAchievementToast(newlyUnlocked[0]);
    }
  }

  applyTheme(themeId) {
    const theme = getThemeConfig(themeId);
    const rootStyle = document.documentElement.style;
    for (const [prop, val] of Object.entries(theme.cssVars)) {
      rootStyle.setProperty(prop, val);
    }
    this.renderer.setVisualTheme?.(theme);
  }

  toggleMute() {
    this.sound.ensureContext();
    this.applySettings({ muted: !this.saveData.settings.muted });
  }

  handleResetProgress() {
    this.saveData = resetAllProgress();
    if (!this.inGameView) {
      this.ui.renderMenuData(this.saveData);
    }
  }

  checkAchievements(context = {}) {
    const { unlockedIds, newlyUnlocked } = evaluateNewAchievements(this.saveData, context);
    if (newlyUnlocked.length > 0) {
      this.saveData = saveUnlockedAchievements(unlockedIds);
      this.ui.showAchievementToast(newlyUnlocked[0]);
    }
  }

  applyTheme(themeId) {
    const theme = getThemeConfig(themeId);
    const rootStyle = document.documentElement.style;
    for (const [prop, val] of Object.entries(theme.cssVars)) {
      rootStyle.setProperty(prop, val);
    }
    this.renderer.setVisualTheme?.(theme);
  }

  prepareLevel(levelId) {
    this.sound.ensureContext();
    this.inGameView = true;
    this.effects.clear();
    this.clearHintTarget();
    this.engine.loadLevel(levelId);
    this.ui.showGame();
    this.renderer.resize();
    this.sound.setMusicLevel(levelId);
    const cfg = getLevelConfig(levelId);
    this.ui.resetHintForLevel(cfg);
    this.ui.updateHud(this.engine.getHudSnapshot(), this.saveData.bestScore);
    this.ui.openLevelIntro(cfg);
  }

  prepareEndless() {
    this.sound.ensureContext();
    this.inGameView = true;
    this.effects.clear();
    this.clearHintTarget();
    this.engine.loadLevel(0, { endless: true });
    this.ui.showGame();
    this.renderer.resize();
    this.sound.setMusicLevel(0);
    this.ui.resetHintForLevel(ENDLESS_CONFIG);
    this.ui.updateHud(this.engine.getHudSnapshot(), this.saveData.endlessBestScore);
    this.ui.openLevelIntro(ENDLESS_CONFIG);
  }

  launchCurrentLevel() {
    this.sound.ensureContext();
    this.clearHintTarget();
    const useCountdown = this.engine.isEndless || this.engine.level >= 6;
    if (!useCountdown) {
      this.ui.setCountdownText('');
      this.engine.start();
      this.sound.startMusic(this.engine.level);
      const bestRef = this.engine.isEndless ? this.saveData.endlessBestScore : this.saveData.bestScore;
      this.ui.updateHud(this.engine.getHudSnapshot(), bestRef);
      return;
    }

    this.cancelCountdown();
    const steps = ['3', '2', '1', 'GO!'];
    let idx = 0;
    const runBeat = () => {
      if (!this.inGameView) {
        this.ui.setCountdownText('');
        return;
      }
      const label = steps[idx];
      this.ui.setCountdownText(label);
      this.sound.playCountdownTick(label === 'GO!');
      if (idx === steps.length - 1) {
        this.engine.start();
        this.sound.startMusic(this.engine.level);
        this.countdownTimerId = window.setTimeout(() => {
          this.ui.setCountdownText('');
          this.countdownTimerId = null;
        }, 320);
        return;
      }
      idx += 1;
      this.countdownTimerId = window.setTimeout(runBeat, 360);
    };
    runBeat();
  }

  cancelCountdown() {
    if (this.countdownTimerId) {
      clearTimeout(this.countdownTimerId);
      this.countdownTimerId = null;
    }
    this.ui.setCountdownText('');
  }

  restartCurrentLevel() {
    this.cancelCountdown();
    this.effects.clear();
    this.clearHintTarget();
    this.engine.loadLevel(this.engine.level, { endless: this.engine.isEndless });
    this.engine.start();
    this.sound.setMusicLevel(this.engine.level);
    this.sound.startMusic(this.engine.level);
    this.ui.resetHintForLevel(this.engine.isEndless ? ENDLESS_CONFIG : getLevelConfig(this.engine.level));
    const bestRef = this.engine.isEndless ? this.saveData.endlessBestScore : this.saveData.bestScore;
    this.ui.updateHud(this.engine.getHudSnapshot(), bestRef);
  }

  clearHintTarget() {
    this.activeHintTarget = null;
    this.hintTargetTimerMs = 0;
    this.ui.els.hintCard.classList.remove('is-active');
    this.ui.hideSnapButton?.();
  }

  snapActiveToHint() {
    if (!this.inGameView || this.engine.status !== 'playing' || !this.activeHintTarget) return;
    const { x, rotDelta } = this.activeHintTarget;
    if (this.engine.alignActivePieceTo(x, rotDelta ?? 0)) {
      this.sound.playRotate();
    }
  }

  triggerStageHint() {
    if (!this.inGameView || this.engine.status !== 'playing') return;
    if (!this.engine.consumeHint()) {
      this.ui.showHintExhausted();
      return;
    }
    this.sound.ensureContext();
    const hint = computeStageHint(this.engine);
    if (!hint) return;
    this.sound.playHint();
    this.activeHintTarget = hint.target;
    this.hintTargetTimerMs = 5000;
    this.ui.showHint(hint, true);
  }

  resumeFromPause() {
    if (this.engine.status === 'paused') {
      this.engine.togglePause();
    }
  }

  openHelpDuringGame() {
    this.pausedForSubDialog = false;
    if (this.engine.status === 'playing') {
      this.engine.togglePause();
      this.pausedForSubDialog = true;
    }
    this.ui.openDialog(this.ui.els.howToDialog);
  }

  handleSubDialogClosed() {
    if (this.pausedForSubDialog) {
      this.pausedForSubDialog = false;
      if (this.inGameView && this.engine.status === 'paused' && !this.ui.els.pauseDialog.open) {
        this.engine.togglePause();
      }
    }
  }

  returnToMenu() {
    this.cancelCountdown();
    this.inGameView = false;
    this.sound.stopMusic();
    this.effects.clear();
    this.ui.showMenu(this.saveData);
  }

  handleInputAction(action) {
    if (action === 'pause') {
      if (!this.inGameView) return;
      if (this.engine.status === 'playing') {
        this.engine.togglePause();
        this.ui.openPauseMenu();
      } else if (this.engine.status === 'paused') {
        this.ui.closeAllDialogs();
        this.engine.togglePause();
      } else if (this.engine.status === 'game_over') {
        this.ui.openGameOver(
          this.engine.getHudSnapshot(),
          this.engine.gameOverReason || 'Arena Overflow',
          analyzeGameOverDebrief(this.engine),
        );
      }
      return;
    }

    if (action === 'restart') {
      if (this.inGameView) {
        this.ui.closeAllDialogs();
        this.restartCurrentLevel();
      }
      return;
    }

    if (this.engine.status !== 'playing') return;

    switch (action) {
      case 'left':
        this.engine.moveLeft();
        break;
      case 'right':
        this.engine.moveRight();
        break;
      case 'rotate':
        this.engine.rotateCW();
        break;
      case 'rotateCCW':
        this.engine.rotateCCW();
        break;
      case 'rotate180':
        this.engine.rotate180();
        break;
      case 'hold':
        this.engine.holdPiece();
        break;
      case 'softDropStart':
        this.engine.setSoftDrop(true);
        break;
      case 'softDropEnd':
        this.engine.setSoftDrop(false);
        break;
      case 'hardDrop':
        this.engine.hardDrop();
        this.clearHintTarget();
        break;
      case 'hint':
        this.triggerStageHint();
        break;
      default:
        break;
    }
  }

  processEngineEvents() {
    const cell = this.renderer.cellSize;
    const events = this.engine.consumeEvents();

    for (const ev of events) {
      switch (ev.type) {
        case 'levelStart':
          this.saveData = recordCareerStats({ gamesPlayed: 1 });
          break;
        case 'move':
          this.sound.playMove();
          break;
        case 'rotate':
          this.sound.playRotate();
          break;
        case 'hardDrop':
          this.effects.spawnDropTrail(
            ev.x,
            ev.startY,
            ev.y,
            ev.matrix,
            cell,
            BUFFER_ROWS,
            PIECE_STYLES[ev.pieceType]?.color ?? '#00f0ff',
          );
          break;
        case 'hold':
          this.sound.playHold();
          this.clearHintTarget();
          break;
        case 'land':
          this.sound.playLand(ev.pieceType === 'heavy');
          this.effects.spawnLandingFlash(ev.cells, cell, BUFFER_ROWS);
          this.clearHintTarget();
          break;
        case 'heavyLand':
          this.sound.playLand(true);
          this.effects.triggerShake(5, 160);
          if (ev.cells?.[0]) {
            const c = ev.cells[0];
            this.effects.spawnPopup(
              (c.col + 0.5) * cell,
              (c.row - BUFFER_ROWS) * cell,
              `+${ev.bonus} HEAVY`,
              '#ff9500',
              0.9,
            );
          }
          break;
        case 'specialSpawned':
          this.ui.showSpecialCallout(ev.specialType);
          break;
        case 'rowsCleared': {
          this.sound.playRowClear(ev.count);
          for (const r of ev.rows) {
            const vy = (r - BUFFER_ROWS) * cell;
            this.effects.spawnRowSweep(vy, this.renderer.boardWidth, cell, '#00f0ff');
          }
          for (const c of ev.clearedCells) {
            this.effects.spawnCellBurst(
              (c.col + 0.5) * cell,
              (c.row - BUFFER_ROWS + 0.5) * cell,
              c.color,
              6,
              150,
            );
          }
          const midRow = ev.rows[Math.floor(ev.rows.length / 2)] - BUFFER_ROWS;
          const label =
            ev.count >= 4
              ? `QUAD +${ev.points}!`
              : ev.count === 3
                ? `TRIPLE +${ev.points}!`
                : ev.count === 2
                  ? `DOUBLE +${ev.points}!`
                  : `+${ev.points}`;
          this.effects.spawnPopup(this.renderer.boardWidth / 2, midRow * cell, label, '#ffe600', ev.count >= 2 ? 1.2 : 1);
          break;
        }
        case 'bombExplode': {
          this.sound.playBomb();
          this.saveData = recordCareerStats({
            bombsDetonated: 1,
            obstaclesSmashed: ev.obstaclesBroken ?? 0,
          });
          this.checkAchievements();
          this.effects.triggerShake(10, 320);
          const bx = (ev.col + 0.5) * cell;
          const by = (ev.row - BUFFER_ROWS + 0.5) * cell;
          this.effects.spawnShockwave(bx, by, cell * 3.1, '#ff4d2e');
          this.effects.spawnCellBurst(bx, by, '#ff7b00', 22, 260);
          for (const c of ev.clearedCells) {
            this.effects.spawnCellBurst(
              (c.col + 0.5) * cell,
              (c.row - BUFFER_ROWS + 0.5) * cell,
              c.color,
              7,
              190,
            );
          }
          const txt = ev.obstaclesBroken > 0 ? `BOOM! +${ev.points} (${ev.obstaclesBroken} OBS)` : `BOOM! +${ev.points}`;
          this.effects.spawnPopup(bx, Math.max(24, by - 14), txt, '#ff7b00', 1.15);
          break;
        }
        case 'lightningStrike': {
          this.sound.playLightning();
          this.saveData = recordCareerStats({
            lightningFired: 1,
            obstaclesSmashed: ev.obstaclesBroken ?? 0,
          });
          this.checkAchievements();
          this.effects.triggerShake(7, 240);
          const lx = (ev.col + 0.5) * cell;
          this.effects.spawnLightningBolt(lx, this.renderer.boardHeight, '#00f5ff');
          for (const c of ev.clearedCells) {
            this.effects.spawnCellBurst(
              (c.col + 0.5) * cell,
              (c.row - BUFFER_ROWS + 0.5) * cell,
              '#00f5ff',
              6,
              180,
            );
          }
          const txt = ev.obstaclesBroken > 0 ? `ZAP! +${ev.points} (${ev.obstaclesBroken} OBS)` : `ZAP! +${ev.points}`;
          this.effects.spawnPopup(
            Math.min(Math.max(lx, 65), this.renderer.boardWidth - 65),
            Math.max(36, (ev.impactRow - BUFFER_ROWS) * cell),
            txt,
            '#00f5ff',
            1.15,
          );
          break;
        }
        case 'rainbowSurge': {
          this.sound.playRainbow();
          this.saveData = recordCareerStats({ rainbowSurges: 1 });
          this.checkAchievements();
          const vy = (ev.row - BUFFER_ROWS) * cell;
          this.effects.spawnRowSweep(vy, this.renderer.boardWidth, cell, '#ffe600');
          for (const c of ev.clearedCells) {
            this.effects.spawnCellBurst(
              (c.col + 0.5) * cell,
              vy + cell * 0.5,
              c.bridged ? '#ffffff' : c.color,
              6,
              160,
            );
          }
          this.effects.spawnPopup(
            this.renderer.boardWidth / 2,
            vy,
            `PRISM CLEAR +${ev.points}!`,
            '#ffe600',
            1.15,
          );
          break;
        }
        case 'rainbowLock':
          this.sound.playRainbow();
          this.effects.spawnPopup(
            (ev.col + 0.5) * cell,
            (ev.row - BUFFER_ROWS) * cell,
            `PRISM +${ev.points}`,
            '#e879f9',
            0.95,
          );
          break;
        case 'chainReaction':
          this.effects.spawnPopup(
            this.renderer.boardWidth / 2,
            Math.max(50, (ev.row - BUFFER_ROWS) * cell - 26),
            `CHAIN REACTION +${ev.bonus}!`,
            '#ff2a85',
            1.25,
          );
          break;
        case 'combo':
          this.sound.playCombo(ev.combo);
          this.saveData = recordCareerStats({ maxCombo: ev.combo });
          this.checkAchievements();
          this.effects.spawnPopup(
            this.renderer.boardWidth / 2,
            cell * 3,
            `COMBO x${ev.multiplier.toFixed(1)}!`,
            '#00ffaa',
            1.25,
          );
          break;
        case 'surgeStart':
        case 'restrictedActive':
          this.sound.playSurge();
          break;
        case 'obstacleBlocked':
          this.effects.spawnPopup(
            this.renderer.boardWidth / 2,
            cell * 4,
            'OBSTACLE BLOCKING ROW!',
            '#ff2a85',
            0.95,
          );
          break;
        case 'levelComplete': {
          this.sound.playLevelComplete();
          const snap = this.engine.getHudSnapshot();
          this.campaignScore += snap.score;
          this.saveData = recordLevelResult({
            levelId: snap.level,
            score: snap.score,
            rowsCleared: snap.rowsCleared,
            completed: true,
            stars: ev.stars ?? 1,
          });
          this.ui.openLevelComplete(snap, ev.bonus, ev.stars ?? 1, ev.noHintBonus ?? 0);
          this.checkAchievements({ noHintClear: (ev.noHintBonus ?? 0) > 0 });
          break;
        }
        case 'victory': {
          this.sound.playLevelComplete();
          const snap = this.engine.getHudSnapshot();
          this.campaignScore += snap.score;
          this.saveData = recordLevelResult({
            levelId: snap.level,
            score: snap.score,
            rowsCleared: snap.rowsCleared,
            completed: true,
            stars: ev.stars ?? 3,
          });
          this.victoryFireworkTimer = 0;
          this.effects.spawnFirework(this.renderer.boardWidth, this.renderer.boardHeight);
          this.ui.openVictory(snap, this.saveData.bestScore, ev.stars ?? 3, this.campaignScore);
          this.checkAchievements({ noHintClear: (ev.noHintBonus ?? 0) > 0 });
          break;
        }
        case 'gameOver': {
          this.sound.playGameOver();
          this.sound.stopMusic();
          const snap = this.engine.getHudSnapshot();
          this.saveData = recordLevelResult({
            levelId: snap.level,
            score: snap.score,
            rowsCleared: snap.rowsCleared,
            completed: false,
            endless: snap.isEndless,
          });
          this.ui.openGameOver(snap, ev.reason, analyzeGameOverDebrief(this.engine));
          this.checkAchievements();
          break;
        }
        default:
          break;
      }
    }
  }

  loop(now) {
    const dtMs = Math.min(now - this.lastFrameTime, 100);
    this.lastFrameTime = now;

    const reducedMotion = Boolean(this.saveData.settings.reducedMotion);
    const activeTheme = this.inGameView ? this.engine.levelConfig.theme : 'neon';
    this.renderer.renderAmbientBackground(dtMs, activeTheme, reducedMotion);

    if (this.inGameView) {
      this.input.update(dtMs);
      this.engine.update(dtMs);
      this.processEngineEvents();

      if (this.hintTargetTimerMs > 0 && this.engine.status === 'playing') {
        this.hintTargetTimerMs = Math.max(0, this.hintTargetTimerMs - dtMs);
        if (this.hintTargetTimerMs === 0) {
          this.clearHintTarget();
        }
      }

      if (this.engine.status === 'victory') {
        this.victoryFireworkTimer += dtMs;
        if (this.victoryFireworkTimer >= 420) {
          this.victoryFireworkTimer = 0;
          this.effects.spawnFirework(this.renderer.boardWidth, this.renderer.boardHeight);
        }
      }

      this.effects.update(dtMs);
      this.renderer.renderGame(this.engine, dtMs, reducedMotion, this.activeHintTarget);
      const bestRef = this.engine.isEndless ? this.saveData.endlessBestScore : this.saveData.bestScore;
      this.ui.updateHud(this.engine.getHudSnapshot(), bestRef);
      if (this.saveData.settings.autoCoach !== false && this.engine.status === 'playing') {
        this.ui.updateLiveCoachClue(getLiveStageClue(this.engine));
      }
    }

    requestAnimationFrame((ts) => this.loop(ts));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new GameApp();
  if ('serviceWorker' in navigator && window.location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
});
