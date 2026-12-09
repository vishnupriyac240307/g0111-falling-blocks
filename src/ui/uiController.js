import { ACHIEVEMENTS } from '../engine/achievements.js';
import { PIECE_STYLES, SPECIAL_DESCRIPTIONS } from '../engine/constants.js';
import { LEVELS, MAX_LEVEL } from '../engine/levels.js';
import { isSpecialPieceType } from '../engine/pieces.js';
import {
  DEFAULT_KEY_BINDINGS,
  getHighestUnlockedLevel,
  getNextResumeLevel,
  getTotalStars,
} from '../engine/storage.js';
import { THEMES } from '../engine/themes.js';

const KEY_LABELS = Object.freeze({
  left: 'Move Left',
  right: 'Move Right',
  down: 'Soft Drop',
  rotate: 'Rotate CW',
  rotateCCW: 'Rotate CCW',
  rotate180: '180° Flip',
  hardDrop: 'Hard Drop',
  hold: 'Hold / Swap',
  hint: 'Stage Hint',
});

function formatKeyBadge(key) {
  if (key === ' ') return 'SPACE';
  if (key === 'arrowleft') return '←';
  if (key === 'arrowright') return '→';
  if (key === 'arrowup') return '↑';
  if (key === 'arrowdown') return '↓';
  return key.toUpperCase();
}

export function formatScoreCard(snapshot, { stars = 0, campaignScore = 0, outcome = 'Cleared' } = {}) {
  const stage = snapshot.isEndless
    ? `Endless Survival (Wave ${snapshot.endlessWave})`
    : `${snapshot.levelCode} – ${snapshot.levelName}`;
  const rating = stars > 0 ? ` | ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}` : '';
  const campaignLine = campaignScore > snapshot.score ? `\nCampaign Run: ${campaignScore.toLocaleString()} pts` : '';
  return `G0111 – Falling Blocks (${outcome})\n${stage}${rating}\nScore: ${snapshot.score.toLocaleString()} | Rows: ${snapshot.rowsCleared} | Max Combo: ${snapshot.maxCombo}x${campaignLine}`;
}

/**
 * Manages DOM screens, HUD bindings, Level Select cards, and native <dialog> modals.
 */
export class UIController {
  constructor(callbacks) {
    this.callbacks = callbacks;
    this.calloutTimer = null;
    this.tutorialDismissed = false;
    this.lastSummaryText = '';
    this.displayedScore = 0;
    this.levelFilter = 'all';
    this.lastSaveData = null;

    this.els = {
      menuScreen: document.getElementById('menu-screen'),
      gameScreen: document.getElementById('game-screen'),
      levelCardsGrid: document.getElementById('level-cards-grid'),
      menuBestScore: document.getElementById('menu-best-score'),
      menuEndlessBest: document.getElementById('menu-endless-best'),
      playBtn: document.getElementById('play-btn'),
      levelFilterBar: document.getElementById('level-filter-bar'),
      masterySummary: document.getElementById('mastery-summary'),
      masteryFill: document.getElementById('mastery-fill'),
      menuMuteBtn: document.getElementById('menu-mute-btn'),
      gameMuteBtn: document.getElementById('game-mute-btn'),

      hudLevelCode: document.getElementById('hud-level-code'),
      hudLevelName: document.getElementById('hud-level-name'),
      hudDifficultyPill: document.getElementById('hud-difficulty-pill'),
      hudProgressPill: document.getElementById('hud-progress-pill'),
      objectivesList: document.getElementById('objectives-list'),
      timerBox: document.getElementById('timer-box'),
      hudTimer: document.getElementById('hud-timer'),
      hudCombo: document.getElementById('hud-combo'),
      hudSpeed: document.getElementById('hud-speed'),
      statusBanner: document.getElementById('status-banner'),
      statusBannerTitle: document.getElementById('status-banner-title'),
      statusBannerDesc: document.getElementById('status-banner-desc'),
      tutorialCard: document.getElementById('tutorial-card'),
      tutorialStepsList: document.getElementById('tutorial-steps-list'),
      hintCard: document.getElementById('hint-card'),
      hintHeadline: document.getElementById('hint-headline'),
      hintMoveText: document.getElementById('hint-move-text'),
      hintFollowupText: document.getElementById('hint-followup-text'),
      hintStageText: document.getElementById('hint-stage-text'),
      hudHintBtn: document.getElementById('hud-hint-btn'),
      hintCardBtn: document.getElementById('hint-card-btn'),
      snapHintBtn: document.getElementById('snap-hint-btn'),

      hudScore: document.getElementById('hud-score'),
      hudBest: document.getElementById('hud-best'),
      hudRows: document.getElementById('hud-rows'),
      boardFrame: document.getElementById('board-frame'),
      holdStatusBadge: document.getElementById('hold-status-badge'),
      nextTypeBadge: document.getElementById('next-type-badge'),
      specialInfoText: document.getElementById('special-info-text'),
      specialCallout: document.getElementById('special-callout'),
      specialCalloutBadge: document.getElementById('special-callout-badge'),
      specialCalloutText: document.getElementById('special-callout-text'),
      countdownOverlay: document.getElementById('countdown-overlay'),

      // Dialogs
      introDialog: document.getElementById('level-intro-dialog'),
      introCode: document.getElementById('intro-code'),
      introTitle: document.getElementById('intro-title'),
      introSubtitle: document.getElementById('intro-subtitle'),
      introDesc: document.getElementById('intro-desc'),
      introFeatures: document.getElementById('intro-features'),
      introHazardPills: document.getElementById('intro-hazard-pills'),
      introStageClue: document.getElementById('intro-stage-clue'),
      introTip: document.getElementById('intro-tip'),

      pauseDialog: document.getElementById('pause-dialog'),
      completeDialog: document.getElementById('level-complete-dialog'),
      completeSubtitle: document.getElementById('complete-subtitle'),
      completeStats: document.getElementById('complete-stats'),

      gameOverDialog: document.getElementById('game-over-dialog'),
      gameOverReason: document.getElementById('gameover-reason'),
      gameOverStats: document.getElementById('gameover-stats'),
      gameOverDebrief: document.getElementById('gameover-debrief'),

      victoryDialog: document.getElementById('victory-dialog'),
      victoryStats: document.getElementById('victory-stats'),

      howToDialog: document.getElementById('how-to-play-dialog'),
      profileDialog: document.getElementById('profile-dialog'),
      profileStatsGrid: document.getElementById('profile-stats-grid'),
      profileAchievementsGrid: document.getElementById('profile-achievements-grid'),
      achievementToast: document.getElementById('achievement-toast'),
      settingsDialog: document.getElementById('settings-dialog'),

      settingSfx: document.getElementById('setting-sfx-volume'),
      settingMusic: document.getElementById('setting-music-volume'),
      settingMute: document.getElementById('setting-mute'),
      settingGhost: document.getElementById('setting-ghost'),
      settingReducedMotion: document.getElementById('setting-reduced-motion'),
      settingStrictProgression: document.getElementById('setting-strict-progression'),
      settingCrt: document.getElementById('setting-crt'),
      settingAutoCoach: document.getElementById('setting-auto-coach'),
      coachToggleBtn: document.getElementById('coach-toggle-btn'),
      menuThemeStrip: document.getElementById('menu-theme-strip'),
      settingsThemeGrid: document.getElementById('settings-theme-grid'),
      keybindGrid: document.getElementById('keybind-grid'),
      resetFeedback: document.getElementById('reset-feedback'),
    };

    this.bindEvents();
    this.installDialogLightDismissFallback();
  }

  bindEvents() {
    document.getElementById('play-btn').addEventListener('click', () => {
      this.callbacks.onStartCampaign();
    });
    document.getElementById('endless-btn').addEventListener('click', () => {
      this.callbacks.onStartEndless();
    });
    document.getElementById('how-to-play-btn').addEventListener('click', () => {
      this.openDialog(this.els.howToDialog);
    });
    document.getElementById('menu-settings-btn').addEventListener('click', () => {
      this.els.resetFeedback.textContent = '';
      this.openDialog(this.els.settingsDialog);
    });
    document.getElementById('menu-profile-btn')?.addEventListener('click', () => {
      this.callbacks.onOpenProfile?.();
    });
    this.els.levelFilterBar?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-filter]');
      if (!btn) return;
      this.levelFilter = btn.dataset.filter;
      for (const pill of this.els.levelFilterBar.querySelectorAll('[data-filter]')) {
        const active = pill === btn;
        pill.classList.toggle('is-active', active);
        pill.setAttribute('aria-pressed', String(active));
      }
      if (this.lastSaveData) {
        this.renderLevelCards(this.lastSaveData);
      }
    });
    this.els.menuMuteBtn.addEventListener('click', () => this.callbacks.onToggleMute());
    this.els.gameMuteBtn.addEventListener('click', () => this.callbacks.onToggleMute());

    document.getElementById('game-menu-btn').addEventListener('click', () => {
      this.callbacks.onReturnToMenu();
    });
    document.getElementById('hud-hint-btn').addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.callbacks.onRequestHint();
    });
    document.getElementById('hint-card-btn').addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.callbacks.onRequestHint();
    });
    this.els.coachToggleBtn?.addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.callbacks.onToggleCoach?.();
    });
    this.els.snapHintBtn?.addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.callbacks.onSnapToHint?.();
    });
    document.getElementById('hud-help-btn').addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.callbacks.onOpenHelpDuringGame();
    });
    document.getElementById('hud-restart-btn').addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.callbacks.onRestartLevel();
    });
    document.getElementById('hud-pause-btn').addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.callbacks.onTogglePause();
    });
    document.getElementById('tutorial-dismiss-btn').addEventListener('click', (e) => {
      e.currentTarget.blur();
      this.tutorialDismissed = true;
      this.els.tutorialCard.hidden = true;
    });

    // Intro Dialog
    document.getElementById('intro-start-btn').addEventListener('click', () => {
      this.els.introDialog.close();
      this.callbacks.onConfirmLaunchLevel();
    });
    document.getElementById('intro-back-btn').addEventListener('click', () => {
      this.els.introDialog.close();
      this.callbacks.onReturnToMenu();
    });

    // Pause Dialog
    document.getElementById('pause-resume-btn').addEventListener('click', () => {
      this.els.pauseDialog.close();
      this.callbacks.onResume();
    });
    document.getElementById('pause-restart-btn').addEventListener('click', () => {
      this.els.pauseDialog.close();
      this.callbacks.onRestartLevel();
    });
    document.getElementById('pause-howto-btn').addEventListener('click', () => {
      this.openDialog(this.els.howToDialog);
    });
    document.getElementById('pause-settings-btn').addEventListener('click', () => {
      this.els.resetFeedback.textContent = '';
      this.openDialog(this.els.settingsDialog);
    });
    document.getElementById('pause-menu-btn').addEventListener('click', () => {
      this.els.pauseDialog.close();
      this.callbacks.onReturnToMenu();
    });

    // Level Complete Dialog
    document.getElementById('complete-next-btn').addEventListener('click', () => {
      this.els.completeDialog.close();
      this.callbacks.onNextLevel();
    });
    document.getElementById('complete-replay-btn').addEventListener('click', () => {
      this.els.completeDialog.close();
      this.callbacks.onRestartLevel();
    });
    document.getElementById('complete-share-btn').addEventListener('click', (e) => {
      this.copySummaryToClipboard(e.currentTarget);
    });

    // Game Over Dialog
    document.getElementById('gameover-retry-btn').addEventListener('click', () => {
      this.els.gameOverDialog.close();
      this.callbacks.onRestartLevel();
    });
    document.getElementById('gameover-menu-btn').addEventListener('click', () => {
      this.els.gameOverDialog.close();
      this.callbacks.onReturnToMenu();
    });
    document.getElementById('gameover-share-btn').addEventListener('click', (e) => {
      this.copySummaryToClipboard(e.currentTarget);
    });

    // Victory Dialog
    document.getElementById('victory-replay-btn').addEventListener('click', () => {
      this.els.victoryDialog.close();
      this.callbacks.onStartCampaign();
    });
    document.getElementById('victory-menu-btn').addEventListener('click', () => {
      this.els.victoryDialog.close();
      this.callbacks.onReturnToMenu();
    });
    document.getElementById('victory-share-btn').addEventListener('click', (e) => {
      this.copySummaryToClipboard(e.currentTarget);
    });

    // Settings Inputs
    this.els.settingSfx.addEventListener('input', () => {
      this.callbacks.onSettingsChange({ sfxVolume: Number(this.els.settingSfx.value) / 100 });
    });
    this.els.settingMusic.addEventListener('input', () => {
      this.callbacks.onSettingsChange({ musicVolume: Number(this.els.settingMusic.value) / 100 });
    });
    this.els.settingMute.addEventListener('change', () => {
      this.callbacks.onSettingsChange({ muted: this.els.settingMute.checked });
    });
    this.els.settingGhost.addEventListener('change', () => {
      this.callbacks.onSettingsChange({ showGhost: this.els.settingGhost.checked });
    });
    this.els.settingReducedMotion.addEventListener('change', () => {
      this.callbacks.onSettingsChange({ reducedMotion: this.els.settingReducedMotion.checked });
    });
    this.els.settingStrictProgression.addEventListener('change', () => {
      this.callbacks.onSettingsChange({
        strictProgression: this.els.settingStrictProgression.checked,
      });
    });
    this.els.settingCrt.addEventListener('change', () => {
      this.callbacks.onSettingsChange({ crtEffect: this.els.settingCrt.checked });
    });
    this.els.settingAutoCoach?.addEventListener('change', () => {
      this.callbacks.onSettingsChange({ autoCoach: this.els.settingAutoCoach.checked });
    });
    document.getElementById('reset-progress-btn').addEventListener('click', () => {
      this.callbacks.onResetProgress();
      this.els.resetFeedback.textContent = 'High scores cleared.';
    });
    document.getElementById('reset-keys-btn').addEventListener('click', () => {
      this.callbacks.onSettingsChange({ keyBindings: { ...DEFAULT_KEY_BINDINGS } });
      this.els.resetFeedback.textContent = 'Key bindings restored to defaults.';
    });

    // Keep pause state consistent if user presses Esc on Pause dialog
    this.els.pauseDialog.addEventListener('cancel', () => {
      this.callbacks.onResume();
    });

    // When closing Guide/Settings during a paused game without Pause menu open, restore Pause menu or resume cleanly
    const onSubDialogClose = () => {
      this.callbacks.onSubDialogClosed?.();
    };
    this.els.howToDialog.addEventListener('close', onSubDialogClose);
    this.els.settingsDialog.addEventListener('close', onSubDialogClose);

    // Prevent accidental Esc dismissal of terminal/intro stage dialogs
    for (const lockedDialog of [
      this.els.introDialog,
      this.els.completeDialog,
      this.els.gameOverDialog,
      this.els.victoryDialog,
    ]) {
      lockedDialog.addEventListener('cancel', (e) => e.preventDefault());
    }
  }

  installDialogLightDismissFallback() {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e, dialog);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e, dialog)) dialog.close();
      });
    }
  }

  isAnyDialogOpen() {
    return Boolean(document.querySelector('dialog[open]'));
  }

  openDialog(dialog) {
    if (!dialog.open) {
      dialog.showModal();
    }
  }

  closeAllDialogs() {
    for (const d of document.querySelectorAll('dialog[open]')) {
      d.close();
    }
  }

  showMenu(saveData) {
    this.closeAllDialogs();
    this.els.menuScreen.hidden = false;
    this.els.gameScreen.hidden = true;
    this.renderMenuData(saveData);
  }

  showGame() {
    this.els.menuScreen.hidden = true;
    this.els.gameScreen.hidden = false;
    this.tutorialDismissed = false;
  }

  renderMenuData(saveData) {
    this.lastSaveData = saveData;
    this.els.menuBestScore.textContent = saveData.bestScore.toLocaleString();
    if (this.els.menuEndlessBest) {
      this.els.menuEndlessBest.textContent = (saveData.endlessBestScore ?? 0).toLocaleString();
    }
    const clearedCount = saveData.completedLevels.length;
    const totalStars = getTotalStars(saveData);
    if (this.els.masterySummary) {
      this.els.masterySummary.textContent = `${clearedCount} / ${MAX_LEVEL} Stages · ${totalStars} / ${MAX_LEVEL * 3} ★`;
    }
    if (this.els.masteryFill) {
      this.els.masteryFill.style.inlineSize = `${Math.round((clearedCount / MAX_LEVEL) * 100)}%`;
    }
    if (this.els.playBtn) {
      const nextLvl = getNextResumeLevel(saveData);
      this.els.playBtn.textContent =
        clearedCount > 0 && nextLvl <= MAX_LEVEL
          ? `Continue LVL ${String(nextLvl).padStart(2, '0')}`
          : 'Play Arcade';
    }
    this.syncAudioUI(saveData.settings);
    this.renderLevelCards(saveData);
  }

  renderLevelCards(saveData) {
    const unlockedUpTo = getHighestUnlockedLevel(saveData);
    const filteredLevels = LEVELS.filter((lvl) => {
      if (this.levelFilter === 'timed') return lvl.objectives.timeLimitSeconds > 0;
      if (this.levelFilter === 'obstacles') return lvl.initialObstacles.length > 0;
      if (this.levelFilter === 'storm') return Boolean(lvl.stormWaves || lvl.allowComplexShapes);
      if (this.levelFilter === 'cleared') return saveData.completedLevels.includes(lvl.id);
      return true;
    });

    const cards = filteredLevels.map((lvl) => {
      const isLocked = lvl.id > unlockedUpTo;
      const card = document.createElement('article');
      card.className = `level-card${isLocked ? ' is-locked' : ''}`;
      card.style.setProperty('--card-accent', lvl.accentColor);

      const top = document.createElement('div');
      top.className = 'level-card-top';

      const badge = document.createElement('span');
      badge.className = 'level-badge';
      badge.textContent = lvl.code;

      const diff = document.createElement('span');
      diff.className = 'diff-pill';
      diff.textContent = lvl.difficulty;

      top.append(badge, diff);

      const title = document.createElement('h3');
      title.textContent = lvl.name;

      const desc = document.createElement('p');
      desc.className = 'level-card-desc';
      desc.textContent = lvl.description;

      const hazardRow = document.createElement('div');
      hazardRow.className = 'card-hazard-row';
      const tags = [];
      if (lvl.objectives.timeLimitSeconds > 0) tags.push(`⏱ ${lvl.objectives.timeLimitSeconds}s`);
      if (lvl.initialObstacles.length > 0) tags.push(`🛡 ${lvl.initialObstacles.length} Obs`);
      if (lvl.restrictedZones) tags.push('⚡ Lasers');
      if (lvl.stormWaves) tags.push('🌀 Storm');
      if (lvl.allowComplexShapes) tags.push('✚ Pentomino');
      if (tags.length === 0) tags.push('✦ Training');
      for (const t of tags) {
        const chip = document.createElement('span');
        chip.className = 'card-hazard-tag';
        chip.textContent = t;
        hazardRow.append(chip);
      }

      const meta = document.createElement('div');
      meta.className = 'level-card-meta';
      const isDone = saveData.completedLevels.includes(lvl.id);
      const best = saveData.levelBestScores[lvl.id] ?? 0;
      const stars = saveData.levelStars?.[lvl.id] ?? 0;

      const statusSpan = document.createElement('span');
      if (isDone && stars > 0) {
        statusSpan.className = 'card-stars';
        statusSpan.textContent = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`;
        statusSpan.setAttribute('aria-label', `${stars} of 3 stars`);
      } else {
        statusSpan.textContent = isDone ? '✓ Cleared' : `Target: ${lvl.objectives.rows} rows`;
      }

      const bestSpan = document.createElement('span');
      bestSpan.append('Best: ');
      const strong = document.createElement('strong');
      strong.textContent = best.toLocaleString();
      bestSpan.append(strong);
      meta.append(statusSpan, bestSpan);

      const playBtn = document.createElement('button');
      playBtn.type = 'button';
      playBtn.className = 'btn btn-secondary btn-sm';
      if (isLocked) {
        playBtn.disabled = true;
        playBtn.textContent = `Clear LVL ${String(lvl.id - 1).padStart(2, '0')} First`;
      } else {
        playBtn.textContent = `Launch ${lvl.code}`;
        playBtn.addEventListener('click', () => this.callbacks.onSelectLevel(lvl.id));
      }

      card.append(top, title, desc, hazardRow, meta, playBtn);
      return card;
    });

    if (cards.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'section-hint';
      empty.textContent = 'No stages match this filter yet — clear a stage first!';
      this.els.levelCardsGrid.replaceChildren(empty);
      return;
    }

    this.els.levelCardsGrid.replaceChildren(...cards);
  }

  syncAudioUI(settings) {
    const muted = Boolean(settings.muted);
    this.els.settingMute.checked = muted;
    this.els.settingSfx.value = Math.round((settings.sfxVolume ?? 0.75) * 100);
    this.els.settingMusic.value = Math.round((settings.musicVolume ?? 0.45) * 100);
    this.els.settingGhost.checked = settings.showGhost !== false;
    this.els.settingReducedMotion.checked = Boolean(settings.reducedMotion);
    if (this.els.settingStrictProgression) {
      this.els.settingStrictProgression.checked = Boolean(settings.strictProgression);
    }
    if (this.els.settingCrt) {
      this.els.settingCrt.checked = Boolean(settings.crtEffect);
    }
    const coachOn = settings.autoCoach !== false;
    if (this.els.settingAutoCoach) {
      this.els.settingAutoCoach.checked = coachOn;
    }
    if (this.els.coachToggleBtn) {
      this.els.coachToggleBtn.textContent = coachOn ? 'Coach: ON' : 'Coach: OFF';
      this.els.coachToggleBtn.setAttribute('aria-pressed', String(coachOn));
    }
    this.renderThemePickers(settings.theme || 'neon-void');
    this.renderKeyBindings(settings.keyBindings ?? DEFAULT_KEY_BINDINGS);

    const iconText = muted ? '🔇' : '🔊';
    this.els.menuMuteBtn.setAttribute('aria-pressed', String(muted));
    this.els.menuMuteBtn.querySelector('.mute-icon').textContent = iconText;
    this.els.menuMuteBtn.querySelector('.mute-label').textContent = muted ? 'Muted' : 'Sound On';

    this.els.gameMuteBtn.setAttribute('aria-pressed', String(muted));
    this.els.gameMuteBtn.querySelector('.mute-icon').textContent = iconText;
  }

  renderKeyBindings(bindings) {
    if (!this.els.keybindGrid) return;
    const buttons = Object.entries(KEY_LABELS).map(([action, label]) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'keybind-btn';

      const nameSpan = document.createElement('span');
      nameSpan.textContent = label;
      const keySpan = document.createElement('span');
      keySpan.className = 'keybind-key';
      keySpan.textContent = formatKeyBadge(bindings[action] ?? DEFAULT_KEY_BINDINGS[action]);

      btn.append(nameSpan, keySpan);
      btn.addEventListener('click', () => {
        btn.classList.add('is-listening');
        keySpan.textContent = 'PRESS KEY';

        const onKey = (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          btn.classList.remove('is-listening');
          if (ev.key === 'Escape') {
            keySpan.textContent = formatKeyBadge(bindings[action] ?? DEFAULT_KEY_BINDINGS[action]);
            return;
          }
          const normalized = ev.code === 'Space' ? ' ' : ev.key.toLowerCase();
          if (normalized === 'p' || normalized === 'r') {
            keySpan.textContent = formatKeyBadge(bindings[action] ?? DEFAULT_KEY_BINDINGS[action]);
            this.els.resetFeedback.textContent = 'P and R are reserved for Pause/Restart.';
            return;
          }
          const updated = { ...bindings, [action]: normalized };
          this.callbacks.onSettingsChange({ keyBindings: updated });
          this.els.resetFeedback.textContent = `${label} bound to ${formatKeyBadge(normalized)}.`;
        };

        window.addEventListener('keydown', onKey, { once: true, capture: true });
      });
      return btn;
    });
    this.els.keybindGrid.replaceChildren(...buttons);
  }

  renderThemePickers(activeThemeId) {
    const containers = [this.els.menuThemeStrip, this.els.settingsThemeGrid].filter(Boolean);
    for (const container of containers) {
      const pills = THEMES.map((t) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'theme-pill-btn';
        btn.setAttribute('aria-pressed', String(t.id === activeThemeId));

        const dots = document.createElement('span');
        dots.className = 'theme-dots';
        dots.setAttribute('aria-hidden', 'true');
        for (const hex of t.preview) {
          const dot = document.createElement('span');
          dot.className = 'theme-dot';
          dot.style.backgroundColor = hex;
          dots.append(dot);
        }

        const label = document.createElement('span');
        label.textContent = t.name;
        btn.append(dots, label);

        btn.addEventListener('click', () => {
          this.callbacks.onSettingsChange({ theme: t.id });
        });
        return btn;
      });
      container.replaceChildren(...pills);
    }
  }

  showHint(hint, active = true) {
    if (!hint) return;
    this.els.hintHeadline.textContent = hint.headline || 'STAGE CLUE';
    this.els.hintMoveText.textContent = hint.moveClue || '';
    if (this.els.hintFollowupText) {
      if (hint.followUpClue) {
        this.els.hintFollowupText.textContent = hint.followUpClue;
        this.els.hintFollowupText.hidden = false;
      } else {
        this.els.hintFollowupText.hidden = true;
      }
    }
    this.els.hintStageText.textContent = hint.stageClue || '';
    if (this.els.snapHintBtn) {
      this.els.snapHintBtn.hidden = !(active && hint.target);
    }
    this.els.hintCard.classList.toggle('is-active', active);
  }

  hideSnapButton() {
    if (this.els.snapHintBtn) this.els.snapHintBtn.hidden = true;
  }

  updateLiveCoachClue(clueText) {
    if (!this.els.hintStageText || this.els.hintStageText.textContent === clueText) return;
    this.els.hintStageText.textContent = clueText;
  }

  showHintExhausted() {
    this.els.hintHeadline.textContent = 'HINT BUDGET EMPTY';
    this.els.hintMoveText.textContent = '0 hints remaining this stage — trust your instincts!';
    if (this.els.hintFollowupText) this.els.hintFollowupText.hidden = true;
    this.els.hintCard.classList.remove('is-active');
  }

  resetHintForLevel(levelConfig) {
    this.els.hintHeadline.textContent = 'STAGE CLUE';
    this.els.hintMoveText.textContent = 'Press H or click Hint (3 per stage) for a live target placement.';
    if (this.els.hintFollowupText) this.els.hintFollowupText.hidden = true;
    this.els.hintStageText.textContent = levelConfig.stageClue || levelConfig.introTip;
    this.els.hintCard.classList.remove('is-active');
  }

  openLevelIntro(levelConfig) {
    this.els.introCode.textContent = levelConfig.code;
    this.els.introTitle.textContent = levelConfig.name;
    this.els.introSubtitle.textContent = `${levelConfig.subtitle} · ${levelConfig.difficulty}`;
    this.els.introDesc.textContent = levelConfig.description;
    if (this.els.introStageClue) {
      this.els.introStageClue.textContent = levelConfig.stageClue || levelConfig.introTip;
    }
    if (this.els.introHazardPills) {
      const tags = [];
      if (levelConfig.objectives?.timeLimitSeconds > 0) tags.push(`⏱ ${levelConfig.objectives.timeLimitSeconds}s Timer`);
      if (levelConfig.initialObstacles?.length > 0) tags.push(`🛡 ${levelConfig.initialObstacles.length} Obstacles`);
      if (levelConfig.restrictedZones) tags.push('⚡ Laser Zones');
      if (levelConfig.speedSurge) tags.push(`🚀 ${levelConfig.speedSurge.label}`);
      if (levelConfig.stormWaves) tags.push('🌀 Storm Waves');
      if (levelConfig.allowComplexShapes) tags.push('✚ Complex Shapes');
      if (tags.length === 0) tags.push('✦ Standard Training');
      const pills = tags.map((txt) => {
        const span = document.createElement('span');
        span.className = 'hazard-pill';
        span.textContent = txt;
        return span;
      });
      this.els.introHazardPills.replaceChildren(...pills);
    }
    this.els.introTip.textContent = levelConfig.introTip;

    const items = levelConfig.features.map((feat) => {
      const li = document.createElement('li');
      li.textContent = feat;
      return li;
    });
    this.els.introFeatures.replaceChildren(...items);
    this.openDialog(this.els.introDialog);
  }

  openPauseMenu() {
    this.openDialog(this.els.pauseDialog);
  }

  openProfileModal(saveData) {
    if (!this.els.profileDialog || !this.els.profileStatsGrid) return;
    const s = saveData.stats ?? {};
    this.renderSummaryTiles(this.els.profileStatsGrid, [
      ['BEST ARCADE SCORE', saveData.bestScore.toLocaleString()],
      ['ENDLESS BEST', (saveData.endlessBestScore ?? 0).toLocaleString()],
      ['TOTAL ROWS CLEARED', saveData.totalRowsCleared.toLocaleString()],
      ['GAMES PLAYED', String(s.gamesPlayed ?? 0)],
      ['MAX COMBO STREAK', `${s.highestCombo ?? 0}x`],
      ['BOMBS DETONATED', String(s.bombsDetonated ?? 0)],
      ['LIGHTNING ZAPS', String(s.lightningFired ?? 0)],
      ['OBSTACLES SMASHED', String(s.obstaclesSmashed ?? 0)],
    ]);
    if (this.els.profileAchievementsGrid) {
      const unlocked = new Set(saveData.unlockedAchievements ?? []);
      const medalNodes = ACHIEVEMENTS.map((m) => {
        const item = document.createElement('div');
        item.className = `achievement-item${unlocked.has(m.id) ? ' is-unlocked' : ''}`;
        const icon = document.createElement('span');
        icon.className = 'achievement-icon';
        icon.setAttribute('aria-hidden', 'true');
        icon.textContent = m.icon;
        const meta = document.createElement('div');
        meta.className = 'achievement-meta';
        const title = document.createElement('strong');
        title.textContent = m.title;
        const desc = document.createElement('span');
        desc.textContent = m.desc;
        meta.append(title, desc);
        item.append(icon, meta);
        return item;
      });
      this.els.profileAchievementsGrid.replaceChildren(...medalNodes);
    }
    this.openDialog(this.els.profileDialog);
  }

  showAchievementToast(medal) {
    if (!this.els.achievementToast || !medal) return;
    this.els.achievementToast.textContent = `${medal.icon} Achievement Unlocked: ${medal.title}!`;
    this.els.achievementToast.hidden = false;
    clearTimeout(this.achievementToastTimer);
    this.achievementToastTimer = window.setTimeout(() => {
      this.els.achievementToast.hidden = true;
    }, 3600);
  }

  openLevelComplete(snapshot, bonus, stars = 1, noHintBonus = 0) {
    const starsStr = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`;
    const masteryText = noHintBonus > 0 ? ` · +${noHintBonus} No-Hint Mastery` : '';
    this.lastSummaryText = formatScoreCard(snapshot, { stars, outcome: 'Stage Cleared' });
    this.els.completeSubtitle.textContent = `${snapshot.levelCode}: ${snapshot.levelName} Cleared (+${bonus} Stage Bonus${masteryText})`;
    this.renderSummaryTiles(this.els.completeStats, [
      ['STAGE RATING', starsStr],
      ['TOTAL SCORE', snapshot.score.toLocaleString()],
      ['ROWS CLEARED', `${snapshot.rowsCleared} / ${snapshot.targetRows}`],
      ['MAX COMBO', `${snapshot.maxCombo}x`],
    ]);
    this.openDialog(this.els.completeDialog);
  }

  openGameOver(snapshot, reason, debrief = '') {
    this.lastSummaryText = formatScoreCard(snapshot, { outcome: 'Game Over' });
    this.els.gameOverReason.textContent = reason;
    if (this.els.gameOverDebrief) {
      this.els.gameOverDebrief.textContent =
        debrief || 'Coach Debrief: Keep the surface flat and watch your 3-piece Next Queue.';
    }
    const rowsValue = snapshot.isEndless
      ? `${snapshot.rowsCleared} (Wave ${snapshot.endlessWave})`
      : `${snapshot.rowsCleared} / ${snapshot.targetRows}`;
    this.renderSummaryTiles(this.els.gameOverStats, [
      ['FINAL SCORE', snapshot.score.toLocaleString()],
      ['ROWS CLEARED', rowsValue],
      ['MAX COMBO', `${snapshot.maxCombo}x`],
      ['STAGE', `${snapshot.levelCode} ${snapshot.levelName}`],
    ]);
    this.openDialog(this.els.gameOverDialog);
  }

  openVictory(snapshot, bestScore, stars = 3, campaignScore = 0) {
    const starsStr = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`;
    this.lastSummaryText = formatScoreCard(snapshot, {
      stars,
      campaignScore,
      outcome: 'Campaign Victory',
    });
    const tiles = [
      ['FINAL RATING', starsStr],
      ['STAGE SCORE', snapshot.score.toLocaleString()],
      ['ALL-TIME BEST', bestScore.toLocaleString()],
      ['ROWS CLEARED', `${snapshot.rowsCleared} / ${snapshot.targetRows}`],
    ];
    if (campaignScore > snapshot.score) {
      tiles[2] = ['CAMPAIGN RUN', campaignScore.toLocaleString()];
    }
    this.renderSummaryTiles(this.els.victoryStats, tiles);
    this.openDialog(this.els.victoryDialog);
  }

  async copySummaryToClipboard(btn) {
    if (!this.lastSummaryText) return;
    try {
      await navigator.clipboard?.writeText(this.lastSummaryText);
      const prev = btn.textContent;
      btn.textContent = 'Copied!';
      window.setTimeout(() => {
        btn.textContent = prev;
      }, 1800);
    } catch {
      btn.textContent = 'Copy Failed';
    }
  }

  renderSummaryTiles(container, pairs) {
    const tiles = pairs.map(([label, val]) => {
      const tile = document.createElement('div');
      tile.className = 'stat-tile';
      const s = document.createElement('span');
      s.textContent = label;
      const b = document.createElement('strong');
      b.textContent = val;
      tile.append(s, b);
      return tile;
    });
    container.replaceChildren(...tiles);
  }

  setCountdownText(text) {
    if (!this.els.countdownOverlay) return;
    if (!text) {
      this.els.countdownOverlay.hidden = true;
      return;
    }
    this.els.countdownOverlay.textContent = text;
    this.els.countdownOverlay.hidden = false;
  }

  showSpecialCallout(specialType) {
    const info = SPECIAL_DESCRIPTIONS[specialType];
    if (!info) return;
    this.els.specialCalloutBadge.textContent = info.badge;
    this.els.specialCalloutText.textContent = `${info.title}: ${info.short}`;
    this.els.specialCallout.hidden = false;

    if (this.calloutTimer) clearTimeout(this.calloutTimer);
    this.calloutTimer = window.setTimeout(() => {
      this.els.specialCallout.hidden = true;
    }, 4200);
  }

  updateHud(snapshot, bestScore) {
    this.els.hudLevelCode.textContent = snapshot.levelCode;
    this.els.hudLevelName.textContent = snapshot.levelName;
    this.els.hudDifficultyPill.textContent = snapshot.difficulty;
    if (this.els.hudProgressPill) {
      if (snapshot.isEndless) {
        this.els.hudProgressPill.textContent = `W${snapshot.endlessWave}`;
      } else {
        const pct = Math.min(100, Math.round((snapshot.rowsCleared / Math.max(1, snapshot.targetRows)) * 100));
        this.els.hudProgressPill.textContent = `${pct}%`;
      }
    }

    if (snapshot.score === 0) {
      this.displayedScore = 0;
    } else if (this.displayedScore < snapshot.score) {
      const step = Math.max(1, Math.ceil((snapshot.score - this.displayedScore) * 0.25));
      this.displayedScore = Math.min(snapshot.score, this.displayedScore + step);
    } else {
      this.displayedScore = snapshot.score;
    }

    this.els.hudScore.textContent = this.displayedScore.toLocaleString();
    this.els.hudBest.textContent = Math.max(bestScore, snapshot.score).toLocaleString();
    if (this.els.boardFrame) {
      this.els.boardFrame.classList.toggle('is-combo-hot', snapshot.combo >= 2);
      this.els.boardFrame.classList.toggle('is-danger', snapshot.dangerLevel === 1);
      this.els.boardFrame.classList.toggle('is-critical', snapshot.dangerLevel >= 2);
    }
    this.els.hudRows.textContent = snapshot.isEndless
      ? `${snapshot.rowsCleared} (W${snapshot.endlessWave})`
      : `${snapshot.rowsCleared} / ${snapshot.targetRows}`;
    this.els.hudCombo.textContent = `${snapshot.comboMultiplier.toFixed(1)}x`;
    this.els.hudSpeed.textContent = `${snapshot.speedFactor.toFixed(1)}x`;
    if (this.els.holdStatusBadge) {
      this.els.holdStatusBadge.textContent = snapshot.canHold ? 'READY' : 'LOCKED';
    }
    if (this.els.hudHintBtn) {
      this.els.hudHintBtn.textContent = `Hint (H · ${snapshot.hintsRemaining})`;
      this.els.hudHintBtn.disabled = snapshot.hintsRemaining <= 0;
    }
    if (this.els.hintCardBtn) {
      this.els.hintCardBtn.disabled = snapshot.hintsRemaining <= 0;
      this.els.hintCardBtn.textContent = snapshot.hintsRemaining > 0 ? `Clue (${snapshot.hintsRemaining})` : '0 left';
    }

    // Objectives
    let objNodes = [];
    if (snapshot.isEndless) {
      const waveProgress = ((snapshot.rowsCleared % 8) / 8) * 100;
      const rowsInWave = snapshot.rowsCleared % 8;
      const endlessRows = [
        { label: `Wave ${snapshot.endlessWave} Progress`, text: `${rowsInWave} / 8 rows`, pct: waveProgress },
        { label: 'Total Rows Cleared', text: String(snapshot.rowsCleared), pct: Math.min(100, snapshot.rowsCleared * 2) },
      ];
      objNodes = endlessRows.map((o) => {
        const wrap = document.createElement('div');
        wrap.className = 'objective-item';
        const row = document.createElement('div');
        row.className = 'objective-row';
        const lbl = document.createElement('span');
        lbl.textContent = o.label;
        const val = document.createElement('strong');
        val.textContent = o.text;
        row.append(lbl, val);
        const track = document.createElement('div');
        track.className = 'progress-track';
        const fill = document.createElement('div');
        fill.className = 'progress-fill';
        fill.style.inlineSize = `${o.pct}%`;
        track.append(fill);
        wrap.append(row, track);
        return wrap;
      });
    } else {
      const objRows = [
        { label: 'Rows Cleared', cur: snapshot.rowsCleared, target: snapshot.targetRows },
      ];
      if (snapshot.targetScore > 0) {
        objRows.push({ label: 'Target Score', cur: snapshot.score, target: snapshot.targetScore });
      }
      if (snapshot.targetObstacles > 0) {
        objRows.push({
          label: 'Obstacles Broken',
          cur: snapshot.obstaclesDestroyed,
          target: snapshot.targetObstacles,
        });
      }

      objNodes = objRows.map((o) => {
        const pct = Math.min(100, Math.round((o.cur / Math.max(1, o.target)) * 100));
        const wrap = document.createElement('div');
        wrap.className = `objective-item${pct >= 100 ? ' is-complete' : ''}`;

        const row = document.createElement('div');
        row.className = 'objective-row';
        const lbl = document.createElement('span');
        lbl.textContent = o.label;
        const val = document.createElement('strong');
        val.textContent = `${Math.min(o.cur, o.target).toLocaleString()} / ${o.target.toLocaleString()}`;
        row.append(lbl, val);

        const track = document.createElement('div');
        track.className = 'progress-track';
        const fill = document.createElement('div');
        fill.className = 'progress-fill';
        fill.style.inlineSize = `${pct}%`;
        track.append(fill);

        wrap.append(row, track);
        return wrap;
      });
    }
    this.els.objectivesList.replaceChildren(...objNodes);

    // Timer (Level 2)
    if (snapshot.remainingMs !== null) {
      this.els.timerBox.hidden = false;
      const totalSec = Math.ceil(snapshot.remainingMs / 1000);
      const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
      const secs = String(totalSec % 60).padStart(2, '0');
      this.els.hudTimer.textContent = `${mins}:${secs}`;
      this.els.hudTimer.classList.toggle('is-low', totalSec <= 20);
    } else {
      this.els.timerBox.hidden = true;
    }

    // Dynamic Status Banner (Surge / Storm Wave / Restricted Zone)
    const colsLabel = snapshot.restrictedColumns.map((c) => c + 1).join(' & ');
    const colsNoun = snapshot.restrictedColumns.length === 1 ? 'column' : 'columns';
    if (snapshot.restrictedPhase === 'warning') {
      this.els.statusBanner.hidden = false;
      this.els.statusBannerTitle.textContent = 'ZONE LOCK INCOMING';
      this.els.statusBannerDesc.textContent = `Clear ${colsNoun} ${colsLabel}!`;
    } else if (snapshot.restrictedPhase === 'active') {
      this.els.statusBanner.hidden = false;
      this.els.statusBannerTitle.textContent = 'RESTRICTED ZONE ACTIVE';
      this.els.statusBannerDesc.textContent = `Laser lock on ${colsNoun} ${colsLabel}.`;
    } else if (snapshot.surgeActive) {
      this.els.statusBanner.hidden = false;
      this.els.statusBannerTitle.textContent = snapshot.surgeLabel || 'SPEED SURGE';
      this.els.statusBannerDesc.textContent = 'Drop speed boosted — stay sharp!';
    } else if (snapshot.stormPhase) {
      this.els.statusBanner.hidden = false;
      this.els.statusBannerTitle.textContent = `WAVE: ${snapshot.stormPhase}`;
      this.els.statusBannerDesc.textContent =
        snapshot.stormPhase === 'HYPER GALE'
          ? 'Peak storm drop speed!'
          : snapshot.stormPhase === 'STORM EYE' || snapshot.stormPhase === 'CALM CORE'
            ? 'Brief calm window — clear obstacles!'
            : 'Storm pressure building.';
    } else {
      this.els.statusBanner.hidden = true;
    }

    // Level 1 Tutorial Checklist
    const showTutorial = snapshot.level === 1 && !this.tutorialDismissed;
    this.els.tutorialCard.hidden = !showTutorial;
    if (showTutorial) {
      for (const li of this.els.tutorialStepsList.querySelectorAll('li[data-step]')) {
        const key = li.dataset.step;
        li.classList.toggle('done', Boolean(snapshot.tutorialProgress[key]));
      }
    }

    // Next Piece / Special Block Info
    const inspectType = isSpecialPieceType(snapshot.activeType)
      ? snapshot.activeType
      : snapshot.nextType;
    const style = PIECE_STYLES[snapshot.nextType];

    if (isSpecialPieceType(snapshot.nextType)) {
      const desc = SPECIAL_DESCRIPTIONS[snapshot.nextType];
      this.els.nextTypeBadge.textContent = desc.badge;
      this.els.specialInfoText.textContent = `${desc.title}: ${desc.short}`;
    } else if (isSpecialPieceType(inspectType)) {
      const desc = SPECIAL_DESCRIPTIONS[inspectType];
      this.els.nextTypeBadge.textContent = style?.name ?? 'STANDARD';
      this.els.specialInfoText.textContent = `Active — ${desc.title}: ${desc.short}`;
    } else {
      this.els.nextTypeBadge.textContent = style?.name ?? 'STANDARD';
      this.els.specialInfoText.textContent =
        snapshot.activeObstacles > 0
          ? `${snapshot.activeObstacles} Obstacle Block(s) remain — use Bomb or Lightning to break them!`
          : 'Align rows cleanly to build Combo multipliers up to 5.0x.';
    }
  }
}
