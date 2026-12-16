export const BGM_TRACKS = {
  village: {
    id: 'village',
    src: './assets/audio/village.mp3',
    title: 'Town Theme (RPG)',
    author: 'cynicmusic (The Cynic Project)',
    license: 'CC0 1.0',
    url: 'https://opengameart.org/content/town-theme-rpg',
  },
  battle: {
    id: 'battle',
    src: './assets/audio/battle.mp3',
    title: 'Battle Theme A',
    author: 'cynicmusic (The Cynic Project)',
    license: 'CC0 1.0',
    url: 'https://opengameart.org/content/battle-theme-a',
  },
  boss: {
    id: 'boss',
    src: './assets/audio/boss.mp3',
    title: 'Boss Battle (Loop)',
    author: 'Pro Sensory / Alex McCulloch',
    license: 'CC0 1.0',
    url: 'https://opengameart.org/content/boss-battle-loop',
  },
};

class BgmManager {
  constructor() {
    this.players = new Map();
    this.unlocked = false;
    this.desiredTrack = 'village';
    this.activeTrack = null;
    this.enabled = true;
    this.volume = 0.45;
    this.ducked = false;
    this.isBackground = typeof document !== 'undefined' ? Boolean(document.hidden) : false;
    this.fadeTimers = new Map();
    this._onVisibilityChange = null;
    this._onPageHide = null;
    this._onPageShow = null;
    this.initLifecycleListeners();
  }

  initLifecycleListeners() {
    if (typeof document !== 'undefined' && !this._onVisibilityChange) {
      this._onVisibilityChange = () => {
        if (document.hidden) {
          this.handleBackground(false);
        } else {
          this.handleForeground();
        }
      };
      document.addEventListener('visibilitychange', this._onVisibilityChange);
    }
    if (typeof window !== 'undefined' && !this._onPageHide) {
      this._onPageHide = () => {
        this.handleBackground(true);
      };
      this._onPageShow = () => {
        if (typeof document === 'undefined' || !document.hidden) {
          this.handleForeground();
        }
      };
      window.addEventListener('pagehide', this._onPageHide);
      window.addEventListener('pageshow', this._onPageShow);
    }
  }

  handleBackground(immediate = false) {
    this.isBackground = true;
    if (!this.activeTrack) return;
    const trackId = this.activeTrack;
    this.activeTrack = null;

    if (immediate) {
      if (this.fadeTimers.has(trackId)) {
        clearInterval(this.fadeTimers.get(trackId));
        this.fadeTimers.delete(trackId);
      }
      const audio = this.players.get(trackId);
      if (audio) {
        audio.volume = 0;
        audio.pause();
      }
      return;
    }

    this.fadeTo(trackId, 0, 220, true);
  }

  handleForeground() {
    if (!this.isBackground) return;
    this.isBackground = false;
    this.syncPlayback();
  }

  getTargetVolume() {
    if (!this.enabled) return 0;
    const base = Math.max(0, Math.min(1, this.volume));
    return this.ducked ? +(base * 0.22).toFixed(3) : base;
  }

  getOrCreateAudio(trackId) {
    if (this.players.has(trackId)) return this.players.get(trackId);
    if (typeof Audio === 'undefined') return null;
    const meta = BGM_TRACKS[trackId];
    if (!meta) return null;
    const audio = new Audio(meta.src);
    audio.loop = true;
    audio.preload = 'none';
    audio.volume = 0;
    this.players.set(trackId, audio);
    return audio;
  }

  fadeTo(trackId, targetVol, durationMs = 450, pauseWhenZero = false) {
    const audio = this.players.get(trackId);
    if (!audio) return;

    if (this.fadeTimers.has(trackId)) {
      clearInterval(this.fadeTimers.get(trackId));
      this.fadeTimers.delete(trackId);
    }

    const startVol = audio.volume;
    const steps = Math.max(1, Math.round(durationMs / 30));
    let step = 0;

    const timer = setInterval(() => {
      step++;
      const t = Math.min(1, step / steps);
      audio.volume = Math.max(0, Math.min(1, startVol + (targetVol - startVol) * t));
      if (t >= 1) {
        clearInterval(timer);
        this.fadeTimers.delete(trackId);
        if (pauseWhenZero && targetVol <= 0.001) {
          audio.pause();
        }
      }
    }, 30);

    this.fadeTimers.set(trackId, timer);
  }

  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    this.syncPlayback();
  }

  setTrack(trackId) {
    if (!BGM_TRACKS[trackId]) return;
    if (this.desiredTrack === trackId && this.activeTrack === trackId) return;
    this.desiredTrack = trackId;
    this.syncPlayback();
  }

  updateSettings({ enabled, volume }) {
    const prevEnabled = this.enabled;
    if (typeof enabled === 'boolean') this.enabled = enabled;
    if (typeof volume === 'number') this.volume = Math.max(0, Math.min(1, volume));

    if (!this.enabled && prevEnabled && this.activeTrack) {
      this.fadeTo(this.activeTrack, 0, 280, true);
      this.activeTrack = null;
      return;
    }
    this.syncPlayback();
  }

  setDucking(isDucked) {
    if (this.ducked === isDucked) return;
    this.ducked = isDucked;
    if (this.unlocked && this.enabled && !this.isBackground && this.activeTrack) {
      this.fadeTo(this.activeTrack, this.getTargetVolume(), 140, false);
    }
  }

  syncPlayback() {
    if (!this.unlocked) return;
    if (!this.enabled || this.isBackground) {
      if (this.activeTrack) {
        this.fadeTo(this.activeTrack, 0, 280, true);
        this.activeTrack = null;
      }
      return;
    }

    const targetId = this.desiredTrack;
    const targetVol = this.getTargetVolume();

    if (this.activeTrack && this.activeTrack !== targetId) {
      this.fadeTo(this.activeTrack, 0, 420, true);
    }

    const audio = this.getOrCreateAudio(targetId);
    if (!audio) return;

    if (this.activeTrack !== targetId || audio.paused) {
      this.activeTrack = targetId;
      audio.play().catch(() => {});
      this.fadeTo(targetId, targetVol, 450, false);
    } else {
      this.fadeTo(targetId, targetVol, 180, false);
    }
  }

  getDebugState() {
    const activeAudio = this.activeTrack ? this.players.get(this.activeTrack) : null;
    return {
      unlocked: this.unlocked,
      desiredTrack: this.desiredTrack,
      activeTrack: this.activeTrack,
      enabled: this.enabled,
      volume: this.volume,
      ducked: this.ducked,
      isBackground: this.isBackground,
      paused: activeAudio ? activeAudio.paused : true,
      targetVolume: this.getTargetVolume(),
      audioVolume: activeAudio ? +activeAudio.volume.toFixed(3) : 0,
    };
  }
}

export const bgmManager = new BgmManager();

if (typeof window !== 'undefined') {
  window.__bgmManager = bgmManager;
}
