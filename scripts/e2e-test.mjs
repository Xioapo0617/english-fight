import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '..');
const PORT = 4173;
const URL = `http://localhost:${PORT}/`;
const SCREENSHOT_DIR = process.env.SCREENSHOT_DIR || resolve(ROOT_DIR, 'test-results', 'screenshots');

function startPreview() {
  const viteBin = resolve(ROOT_DIR, 'node_modules', 'vite', 'bin', 'vite.js');
  const proc = spawn(process.execPath, [viteBin, 'preview', '--port', String(PORT), '--strictPort'], {
    cwd: ROOT_DIR,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return new Promise((resolvePromise, reject) => {
    const start = Date.now();
    const check = async () => {
      try {
        const res = await fetch(URL);
        if (res.ok) {
          resolvePromise(proc);
          return;
        }
      } catch {
        // not ready yet
      }
      if (Date.now() - start > 15000) {
        proc.kill();
        reject(new Error('Preview server timeout'));
        return;
      }
      setTimeout(check, 200);
    };
    check();
  });
}

async function assertOneScreen(page, label, w, h) {
  const metrics = await page.evaluate(() => {
    const doc = document.documentElement;
    const shell = document.querySelector('.app-shell');
    const retreat = document.querySelector('[data-testid="btn-retreat"]');
    const qCard = document.querySelector('[data-testid="question-card"]');
    return {
      docScrollH: doc.scrollHeight,
      docClientH: doc.clientHeight,
      docScrollW: doc.scrollWidth,
      docClientW: doc.clientWidth,
      shellScrollH: shell ? shell.scrollHeight : 0,
      shellClientH: shell ? shell.clientHeight : 0,
      retreatRect: retreat ? retreat.getBoundingClientRect().toJSON() : null,
      qCardRect: qCard ? qCard.getBoundingClientRect().toJSON() : null,
    };
  });
  console.log(`[Viewport ${w}x${h} - ${label}]`, JSON.stringify({
    doc: `${metrics.docScrollW}x${metrics.docScrollH} / ${metrics.docClientW}x${metrics.docClientH}`,
    shell: `${metrics.shellScrollH} / ${metrics.shellClientH}`,
    retreatBottom: metrics.retreatRect?.bottom,
    qCardBottom: metrics.qCardRect?.bottom,
  }));

  if (metrics.docScrollH > h + 1) throw new Error(`${label}: vertical overflow ${metrics.docScrollH} > ${h}`);
  if (metrics.docScrollW > w + 1) throw new Error(`${label}: horizontal overflow ${metrics.docScrollW} > ${w}`);
  if (metrics.retreatRect && (metrics.retreatRect.top < 0 || metrics.retreatRect.bottom > h)) {
    throw new Error(`${label}: retreat button out of viewport`);
  }
  if (metrics.qCardRect && metrics.qCardRect.bottom > h + 1) {
    throw new Error(`${label}: question card clipped (${metrics.qCardRect.bottom} > ${h})`);
  }
}

async function run() {
  mkdirSync(SCREENSHOT_DIR, { recursive: true });
  const server = await startPreview();
  const browser = await chromium
    .launch({ headless: true, channel: 'msedge' })
    .catch(() => chromium.launch({ headless: true, channel: 'chrome' }))
    .catch(() => chromium.launch({ headless: true }));
  const errors = [];

  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));

    await page.goto(URL, { waitUntil: 'networkidle' });

    // 0. Before first interaction: BGM must stay locked (no mobile autoplay error)
    const preUnlock = await page.evaluate(() => window.__bgmManager.getDebugState());
    if (preUnlock.unlocked) throw new Error('BGM should not be unlocked before user gesture');

    // 0b. Welcome Screen on fresh device (no local save)
    await page.getByTestId('welcome-screen').waitFor();
    const titleText = await page.getByTestId('welcome-title').textContent();
    if (!titleText?.includes('歡迎來到單字勇者')) {
      throw new Error(`Unexpected welcome title: ${titleText}`);
    }
    const warnText = await page.getByTestId('welcome-guest-warning').textContent();
    if (!warnText?.includes('訪客資料只存在這台裝置，不會同步，換裝置或清除瀏覽資料進度會不見')) {
      throw new Error(`Unexpected welcome warning: ${warnText}`);
    }
    await page.getByTestId('btn-welcome-google').waitFor();
    await page.getByTestId('btn-welcome-guest').waitFor();
    await page.waitForTimeout(250);
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'welcome-screen-390x844.png') });

    // Also capture desktop fullscreen welcome screenshot
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(150);
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'welcome-screen-1280x800.png') });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(100);

    // Click Guest Login -> proceeds to Character Creation
    await page.getByTestId('btn-welcome-guest').click();

    // 1. Character Creation (first click unlocks BGM on village track) + lock warning
    await page.getByTestId('character-modal').waitFor();

    // 1a. Reloading with incomplete character creation default save must still show Welcome Screen
    await page.reload();
    await page.getByTestId('welcome-screen').waitFor();
    await page.getByTestId('btn-welcome-guest').click();
    await page.getByTestId('character-modal').waitFor();

    // 1b-dice. Verify dice button is on the right of name input and never repeats previous rolled name
    const diceBtn = page.getByTestId('btn-random-hero-name');
    await diceBtn.waitFor();
    const inputBox = await page.getByTestId('input-hero-name').boundingBox();
    const diceBox = await diceBtn.boundingBox();
    if (!inputBox || !diceBox || diceBox.x <= inputBox.x) {
      throw new Error('Dice button should be positioned to the right of hero name input');
    }
    let prevRolled = await page.getByTestId('input-hero-name').inputValue();
    for (let r = 0; r < 10; r++) {
      await diceBtn.click();
      const rolled = await page.getByTestId('input-hero-name').inputValue();
      if (!rolled || rolled.length > 14) {
        throw new Error(`Invalid rolled hero name: "${rolled}"`);
      }
      if (rolled === prevRolled) {
        throw new Error(`Consecutive dice roll repeated previous name: "${rolled}"`);
      }
      prevRolled = rolled;
    }
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'char-dice-name-390x844.png') });

    await page.getByTestId('input-hero-name').fill('測試勇者');
    await page.getByTestId('btn-gender-female').click();
    await page.getByTestId('btn-save-character').click();
    await page.getByTestId('character-lock-warning').waitFor();
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'char-lock-warning-390x844.png') });
    await page.getByTestId('btn-confirm-create-character').click();

    // 1b. Post-creation 16-question adaptive assessment appears; complete it and verify no forced daily-goal popup
    await page.getByTestId('assessment-modal').waitFor();
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'assessment-modal-390x844.png') });
    for (let q = 0; q < 16; q++) {
      await page.getByTestId('assessment-opt-0').click();
      await page.waitForTimeout(40);
    }
    await page.getByTestId('assessment-result-summary').waitFor();
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'assessment-result-390x844.png') });
    await page.getByTestId('btn-finish-assessment').click();
    await page.waitForTimeout(200);
    if (await page.getByTestId('daily-goal-modal').isVisible()) {
      throw new Error('Daily goal modal should not auto-popup after assessment');
    }

    // 1c. Reloading with existing local save must NOT show Welcome Screen
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByTestId('map-scroll').waitFor();
    if ((await page.getByTestId('welcome-screen').count()) > 0) {
      throw new Error('Welcome screen must NOT appear when local save already exists');
    }
    const syncPillCount = await page.getByTestId('sync-status-pill').count();
    if (syncPillCount > 0) {
      throw new Error('Top bar sync-status-pill should be removed');
    }

    // Verify topic pill is in top-bar between hero-pill and hud-gold, and only says "🎯 主題"
    const topicPosOk = await page.evaluate(() => {
      const topBar = document.querySelector('.top-bar');
      const hero = topBar?.querySelector('[data-testid="btn-hero-profile"]');
      const topic = topBar?.querySelector('[data-testid="btn-daily-goal"]');
      const gold = topBar?.querySelector('[data-testid="hud-gold"]');
      const mapTopic = document.querySelector('.home-body [data-testid="btn-daily-goal"]');
      if (!hero || !topic || !gold || mapTopic) return false;
      const hr = hero.getBoundingClientRect();
      const tr = topic.getBoundingClientRect();
      const gr = gold.getBoundingClientRect();
      return hr.right <= tr.left + 2 && tr.right <= gr.left + 2;
    });
    if (!topicPosOk) {
      throw new Error('Topic pill must be inside .top-bar between hero-pill and hud-gold, and removed from map');
    }

    await page.getByTestId('btn-daily-goal').click();
    await page.getByTestId('daily-goal-modal').waitFor();
    await page.getByTestId('daily-goal-topic-travel').click();
    await page.getByTestId('daily-goal-topic-tech').click();
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'daily-goal-modal-390x844.png') });
    await page.getByTestId('btn-save-daily-goal').click();
    await page.waitForTimeout(300);
    const goalPillText = (await page.getByTestId('btn-daily-goal').textContent()).trim();
    if (goalPillText !== '🎯 主題') {
      throw new Error(`Expected short topic pill to only say "🎯 主題", got: ${goalPillText}`);
    }
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'home-top-bar-390x844.png') });
    await assertOneScreen(page, 'Home 390x844', 390, 844);

    // Check side rail buttons do not overlap stage nodes at 390x844
    const overlap844 = await page.evaluate(() => {
      const rails = Array.from(document.querySelectorAll('.rail-btn')).map((el) => el.getBoundingClientRect());
      const nodes = Array.from(document.querySelectorAll('.stage-node-wrap')).map((el) => el.getBoundingClientRect());
      for (const r of rails) {
        for (const n of nodes) {
          if (n.width === 0 || n.height === 0) continue;
          const xOverlap = r.left < n.right && r.right > n.left;
          const yOverlap = r.top < n.bottom && r.bottom > n.top;
          if (xOverlap && yOverlap) return true;
        }
      }
      return false;
    });
    if (overlap844) throw new Error('Side rail buttons overlapped a stage node at 390x844');

    // 1c. Verify hero profile modal shows name, login method, sync status + sync now, and feedback button (no lock notice)
    await page.getByTestId('btn-hero-profile').click();
    await page.getByTestId('character-login-method').waitFor();
    const loginMethodText = await page.getByTestId('character-login-method').textContent();
    if (!loginMethodText.includes('未登入')) throw new Error(`Expected 未登入, got: ${loginMethodText}`);
    const charSyncText = await page.getByTestId('character-sync-status').textContent();
    if (!charSyncText.includes('本機')) throw new Error(`Expected 本機 sync status, got: ${charSyncText}`);
    await page.getByTestId('btn-character-sync-now').waitFor();
    await page.getByTestId('btn-open-feedback').waitFor();
    if ((await page.getByTestId('character-locked-notice').count()) > 0) {
      throw new Error('character-locked-notice should be removed');
    }
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'character-readonly-390x844.png') });
    await page.getByTestId('btn-close-character-readonly').click();

    // 2. Login & Share Code (create friend account first so valid code exists, reject unknown code)
    await page.getByTestId('btn-login-share').click();
    await page.getByTestId('input-new-account').fill('好友B');
    await page.getByTestId('btn-create-account').click();
    const friendCodeLine = await page.locator('.modal-body').textContent();
    const matchCode = friendCodeLine.match(/我的分享代碼：([A-Z0-9-]+)/);
    const friendCode = matchCode ? matchCode[1] : '';
    // Switch back to first account (測試勇者)
    await page.getByRole('button', { name: '切換' }).first().click();

    await page.getByTestId('btn-claim-login').click();
    // Invalid code should be rejected
    await page.getByTestId('input-friend-code').fill('NOPE999');
    await page.getByTestId('btn-redeem-code').click();
    const errMsg = await page.getByTestId('share-msg').textContent();
    if (!errMsg.includes('查無')) throw new Error(`Expected unknown code error, got: ${errMsg}`);

    // Valid friend code grants 30G (total = 30 + 10 + 30 = 70G < 80G)
    await page.getByTestId('input-friend-code').fill(friendCode);
    await page.getByTestId('btn-redeem-code').click();
    const shareMsg = await page.getByTestId('share-msg').textContent();
    console.log('Share redeem msg:', shareMsg);
    await page.getByTestId('btn-google-login').waitFor();
    await page.waitForTimeout(200);
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'login-share-390x844.png') });
    await page.locator('.modal-close').click();

    // 3. Shop (verify 70G cannot buy 80G cheapest equip) & Equipment enhance
    await page.getByTestId('btn-shop').click();
    const buyDisabled = await page.getByTestId('btn-buy-x_lucky_clover').isDisabled();
    if (!buyDisabled) throw new Error('Expected 70G to be unable to buy 80G equipment');
    await page.locator('.modal-close').click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'home-390x844.png') });

    await page.getByTestId('dock-equip-weapon').click();
    await page.getByTestId('equipment-modal').waitFor();
    await page.getByTestId('btn-enhance-w_wood_sword').click();
    await page.waitForTimeout(250);
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'equip-390x844.png') });
    await page.locator('.modal-close').click();

    // 4. Boss lock & Jump+10 lock check at Lv.1, plus Codex, WrongPool, Daily, Leaderboard, Settings
    const jumpDisabled = await page.getByTestId('btn-jump-10').isDisabled();
    if (!jumpDisabled) throw new Error('Jump+10 should be locked before Lv.3');

    await page.getByTestId('btn-boss-entry').click();
    await page.getByTestId('boss-lock-banner').waitFor();
    const bossDisabled = await page.getByTestId('btn-boss-fight-free').isDisabled();
    if (!bossDisabled) throw new Error('Boss should be locked before clearing stage 5 or Lv.5');
    await page.locator('.modal-close').click();

    await page.getByTestId('btn-leaderboard').click();
    const lbText = await page.getByTestId('leaderboard-modal').textContent();
    if (!lbText.includes('新手勇者')) throw new Error('Leaderboard should display hero title');
    if (!lbText.includes('已學單字')) throw new Error('Leaderboard should display learned word count');
    await page.getByTestId('input-add-friend-code').waitFor();
    await page.waitForTimeout(200);
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'leaderboard-390x844.png') });
    await page.getByTestId('tab-global-lb').click();
    await page.waitForTimeout(250);
    await page.locator('.modal-close').click();

    // 4a. Side rail modals
    for (const btnId of ['btn-codex', 'btn-wrong-pool', 'btn-daily']) {
      await page.getByTestId(btnId).click();
      await page.locator('.modal-close').click();
    }

    // 4b. Settings Modal: test BGM toggle, volume slider, license credits, and verify assessment/feedback removed
    await page.getByTestId('btn-settings').click();
    await page.getByTestId('settings-modal').waitFor();
    const bgmAfterUnlock = await page.evaluate(() => window.__bgmManager.getDebugState());
    if (!bgmAfterUnlock.unlocked || bgmAfterUnlock.activeTrack !== 'village') {
      throw new Error(`Expected village BGM unlocked, got ${JSON.stringify(bgmAfterUnlock)}`);
    }
    await page.getByTestId('toggle-bgm').uncheck();
    await page.waitForTimeout(100);
    const bgmMuted = await page.evaluate(() => window.__bgmManager.getDebugState());
    if (bgmMuted.enabled !== false) throw new Error('BGM toggle off failed');
    await page.getByTestId('toggle-bgm').check();
    await page.getByTestId('slider-bgm-volume').fill('0.6');
    await page.getByTestId('slider-bgm-volume').dispatchEvent('change');
    await page.getByTestId('btn-toggle-guide').click();
    const guideText = await page.getByTestId('guide-content').textContent();
    if (!guideText.includes('OpenGameArt CC0')) throw new Error('Missing BGM license credits in guide');
    if ((await page.getByTestId('btn-retest-assessment').count()) > 0) {
      throw new Error('btn-retest-assessment should be removed from Settings');
    }
    if ((await page.getByTestId('btn-open-feedback').count()) > 0) {
      throw new Error('btn-open-feedback should be removed from Settings');
    }
    await page.waitForTimeout(200);
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'settings-bgm-390x844.png') });

    // Verify Global Leaderboard toggle defaults to true, hides global tab when off, and persists locally
    const globalLbToggle = page.getByTestId('toggle-global-leaderboard');
    if (!(await globalLbToggle.isChecked())) {
      throw new Error('toggle-global-leaderboard should default to checked');
    }
    await globalLbToggle.uncheck();
    await page.waitForTimeout(100);
    const savedGlobalSetting = await page.evaluate(() => {
      const raw = localStorage.getItem('toeic_rpg_v2_store');
      return raw ? JSON.parse(raw)?.settings?.globalLeaderboardEnabled : undefined;
    });
    if (savedGlobalSetting !== false) {
      throw new Error(`Expected globalLeaderboardEnabled=false in localStorage, got ${savedGlobalSetting}`);
    }
    await page.locator('.modal-close').click();

    await page.getByTestId('btn-leaderboard').click();
    await page.getByTestId('leaderboard-modal').waitFor();
    if ((await page.getByTestId('tab-global-lb').count()) > 0) {
      throw new Error('tab-global-lb should be hidden when globalLeaderboardEnabled is false');
    }
    await page.getByTestId('leaderboard-global-disabled-hint').waitFor();
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'leaderboard-friends-only-390x844.png') });
    await page.locator('.modal-close').click();

    // Re-enable global leaderboard toggle
    await page.getByTestId('btn-settings').click();
    await page.getByTestId('toggle-global-leaderboard').check();
    await page.locator('.modal-close').click();

    // 4c. Feedback Modal from Character Modal (verify auto-attached stage, level, screen size)
    await page.getByTestId('btn-hero-profile').click();
    await page.getByTestId('btn-open-feedback').click();
    await page.getByTestId('feedback-modal').waitFor();
    await page.getByTestId('feedback-type-建議').click();
    await page.getByTestId('input-feedback-message').fill('建議增加更多每日任務');
    const fbMeta = await page.getByTestId('feedback-meta').textContent();
    if (!fbMeta.includes('390x844') || !fbMeta.includes('Lv.1')) {
      throw new Error(`Expected stage/level/screenSize in feedback meta, got: ${fbMeta}`);
    }
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'feedback-modal-390x844.png') });
    await page.locator('.modal-close').click();

    // 5. Battle at 390x844 first (verify track switches to 'battle' and TTS ducks BGM!)
    await page.getByTestId('btn-start-adventure').click();
    await page.getByTestId('battle-screen').waitFor();
    await page.waitForTimeout(300);
    const battleBgm = await page.evaluate(() => window.__bgmManager.getDebugState());
    if (battleBgm.activeTrack !== 'battle') throw new Error(`Expected battle BGM, got ${battleBgm.activeTrack}`);

    // Verify TTS ducking reduces BGM target volume and restores after speech
    await page.getByRole('button', { name: '發音' }).click();
    await page.waitForTimeout(80);
    const duckedBgm = await page.evaluate(() => window.__bgmManager.getDebugState());
    if (!duckedBgm.ducked || duckedBgm.targetVolume >= duckedBgm.volume) {
      throw new Error(`Expected BGM ducking during TTS, got ${JSON.stringify(duckedBgm)}`);
    }
    await page.waitForTimeout(2200);
    const restoredBgm = await page.evaluate(() => window.__bgmManager.getDebugState());
    if (restoredBgm.ducked) throw new Error('BGM ducking did not restore after TTS');

    // Verify Boss BGM track transition
    await page.evaluate(() => window.__bgmManager.setTrack('boss'));
    await page.waitForTimeout(150);
    const bossBgm = await page.evaluate(() => window.__bgmManager.getDebugState());
    if (bossBgm.activeTrack !== 'boss') throw new Error(`Expected boss BGM, got ${bossBgm.activeTrack}`);
    await page.evaluate(() => window.__bgmManager.setTrack('battle'));

    // Verify BGM pauses on visibilitychange hidden and resumes on visible
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(300);
    const hiddenBgm = await page.evaluate(() => window.__bgmManager.getDebugState());
    if (!hiddenBgm.isBackground || hiddenBgm.activeTrack !== null || !hiddenBgm.paused) {
      throw new Error(`Expected BGM paused in background, got ${JSON.stringify(hiddenBgm)}`);
    }
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(200);
    const resumedBgm = await page.evaluate(() => window.__bgmManager.getDebugState());
    if (resumedBgm.isBackground || resumedBgm.activeTrack !== 'battle') {
      throw new Error(`Expected BGM resumed in foreground, got ${JSON.stringify(resumedBgm)}`);
    }

    // Verify BGM pauses immediately on pagehide and does not auto-resume if manually disabled
    await page.evaluate(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    const pageHideBgm = await page.evaluate(() => window.__bgmManager.getDebugState());
    if (!pageHideBgm.isBackground || pageHideBgm.activeTrack !== null || !pageHideBgm.paused) {
      throw new Error(`Expected BGM paused on pagehide, got ${JSON.stringify(pageHideBgm)}`);
    }
    await page.evaluate(() => {
      window.__bgmManager.updateSettings({ enabled: false });
      window.dispatchEvent(new Event('pageshow'));
    });
    await page.waitForTimeout(150);
    const manualOffBgm = await page.evaluate(() => window.__bgmManager.getDebugState());
    if (manualOffBgm.enabled || manualOffBgm.activeTrack !== null) {
      throw new Error(`BGM should NOT auto-resume when manually disabled, got ${JSON.stringify(manualOffBgm)}`);
    }
    await page.evaluate(() => window.__bgmManager.updateSettings({ enabled: true }));

    await assertOneScreen(page, 'Battle Vocab 390x844', 390, 844);
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'battle-390x844.png') });

    // 6. Switch to short viewport 390x660 in Battle
    await page.setViewportSize({ width: 390, height: 660 });
    await page.waitForTimeout(250);
    await assertOneScreen(page, 'Battle Vocab 390x660', 390, 660);
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'battle-390x660.png') });

    // Use item from top-right circular button
    await page.getByTestId('btn-item-fab').click();
    await page.getByTestId('use-item-hint').click();
    const popVisible = await page.getByTestId('item-popover').isVisible();
    if (popVisible) throw new Error('Item popover did not auto-close after use');

    // Answer question 1 (vocab) -> moves to question 2 (matching)
    await page.locator('.opt-btn:not(.eliminated)').first().click();
    await page.waitForTimeout(550);
    await page.getByTestId('matching-board').waitFor();
    await assertOneScreen(page, 'Battle Matching 390x660', 390, 660);

    // Complete matching -> cloze -> spelling, then verify spelling layout at 390x660 and 390x844
    for (let m = 0; m < 5; m++) {
      const nextLeft = page.locator('[data-match-left]:not([disabled])').first();
      if (!(await nextLeft.isVisible())) break;
      const id = await nextLeft.getAttribute('data-match-left');
      if (id) {
        await nextLeft.click();
        await page.locator(`[data-match-right="${id}"]:not([disabled])`).click();
        await page.waitForTimeout(120);
      }
    }
    await page.waitForTimeout(450);
    // Question 3 (cloze)
    await page.locator('.opt-btn').first().click();
    await page.waitForTimeout(550);
    // Question 4 (spelling)
    await page.getByTestId('spelling-board').waitFor();
    const spellMetrics = await page.evaluate(() => {
      const tiles = Array.from(document.querySelectorAll('.spell-tile'));
      const slots = Array.from(document.querySelectorAll('.spell-slot'));
      const tRect = tiles[0]?.getBoundingClientRect();
      const sRect = slots[0]?.getBoundingClientRect();
      return {
        count: tiles.length,
        tileW: tRect ? Math.round(tRect.width) : 0,
        tileH: tRect ? Math.round(tRect.height) : 0,
        slotW: sRect ? Math.round(sRect.width) : 0,
        slotH: sRect ? Math.round(sRect.height) : 0,
      };
    });
    console.log('Spelling tile/slot metrics:', JSON.stringify(spellMetrics));
    const expectedMin = spellMetrics.count <= 7 ? 56 : 44;
    if (spellMetrics.tileW < expectedMin || spellMetrics.tileH < expectedMin) {
      throw new Error(`Expected spelling tile >= ${expectedMin}px, got ${spellMetrics.tileW}x${spellMetrics.tileH}`);
    }
    if (spellMetrics.slotW < expectedMin || spellMetrics.slotH < expectedMin) {
      throw new Error(`Expected spelling slot >= ${expectedMin}px, got ${spellMetrics.slotW}x${spellMetrics.slotH}`);
    }
    await assertOneScreen(page, 'Battle Spelling 390x660', 390, 660);
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'battle-spelling-390x660.png') });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    await assertOneScreen(page, 'Battle Spelling 390x844', 390, 844);
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'battle-spelling-390x844.png') });
    await page.setViewportSize({ width: 390, height: 660 });
    await page.waitForTimeout(150);

    // Retreat back to map and verify Home 390x660
    await page.getByTestId('btn-retreat').click();
    await page.getByTestId('map-scroll').waitFor();
    await page.waitForTimeout(250);
    await assertOneScreen(page, 'Home 390x660', 390, 660);
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'home-390x660.png') });

    // 7. Verify hero layering & offset when currentStage is right before mini-boss (stage 4 before stage 5)
    await page.evaluate(() => {
      const raw = localStorage.getItem('toeic_rpg_v2_store');
      const store = JSON.parse(raw);
      store.accounts = store.accounts.map((a) =>
        a.id === store.activeId ? { ...a, stage: 4, maxStage: 4 } : a
      );
      localStorage.setItem('toeic_rpg_v2_store', JSON.stringify(store));
    });
    await page.reload({ waitUntil: 'networkidle' });
    await page.getByTestId('map-hero-anchor').waitFor();
    await page.waitForTimeout(250);

    const assertHeroClearOfBoss = async (label) => {
      const info = await page.evaluate(() => {
        const hero = document.querySelector('[data-testid="map-hero-anchor"]');
        const bossNode = document.querySelector('[data-testid="stage-node-5"]');
        const bossWrap = bossNode?.closest('.stage-node-wrap');
        const mapScroll = document.querySelector('[data-testid="map-scroll"]');
        const idleEl = hero?.querySelector('.chibi-idle');
        if (!hero || !bossNode || !bossWrap || !mapScroll) return null;
        const hRect = hero.getBoundingClientRect();
        const bRect = bossNode.getBoundingClientRect();
        const mRect = mapScroll.getBoundingClientRect();
        const overlapX = Math.max(0, Math.min(hRect.right, bRect.right) - Math.max(hRect.left, bRect.left));
        const overlapY = Math.max(0, Math.min(hRect.bottom, bRect.bottom) - Math.max(hRect.top, bRect.top));
        return {
          heroZ: Number(getComputedStyle(hero).zIndex),
          wrapZ: Number(getComputedStyle(bossWrap).zIndex),
          hasFloatAnim: Boolean(idleEl && getComputedStyle(idleEl).animationName !== 'none'),
          overlapArea: overlapX * overlapY,
          insideMapX: hRect.left >= mRect.left && hRect.right <= mRect.right,
          insideMapY: hRect.top >= mRect.top && hRect.bottom <= mRect.bottom,
        };
      });
      if (!info) throw new Error(`${label}: missing hero or stage-node-5`);
      if (!(info.heroZ > info.wrapZ)) {
        throw new Error(`${label}: hero z-index (${info.heroZ}) must exceed node wrap z-index (${info.wrapZ})`);
      }
      if (!info.hasFloatAnim) {
        throw new Error(`${label}: hero float animation (.chibi-idle) missing`);
      }
      if (info.overlapArea > 0) {
        throw new Error(`${label}: hero overlaps adjacent mini-boss node (area=${info.overlapArea})`);
      }
      if (!info.insideMapX || !info.insideMapY) {
        throw new Error(`${label}: hero clipped outside map viewport: ${JSON.stringify(info)}`);
      }
    };

    await assertHeroClearOfBoss('Pre-miniboss 390x660');
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'home-stage4-390x660.png') });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    await assertHeroClearOfBoss('Pre-miniboss 390x844');
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'home-stage4-390x844.png') });

    // Check 0 console errors & no broken <img>
    const brokenImgs = await page.evaluate(() =>
      Array.from(document.querySelectorAll('img')).filter((img) => !img.complete || img.naturalWidth === 0).length
    );
    if (brokenImgs > 0) throw new Error(`Found ${brokenImgs} broken images`);
    // 8. Verify cross-day topic persistence (no auto popup, no reuse banner) & battle settlement topic count
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => {
      const raw = localStorage.getItem('toeic_rpg_v2_store');
      const store = JSON.parse(raw);
      store.accounts = store.accounts.map((a) =>
        a.id === store.activeId
          ? {
              ...a,
              stage: 1,
              maxStage: 1,
              dailyGoal: { ...(a.dailyGoal || {}), date: '2026-12-16', topics: ['travel', 'tech'] },
            }
          : a
      );
      localStorage.setItem('toeic_rpg_v2_store', JSON.stringify(store));
    });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(250);
    if (await page.getByTestId('assessment-modal').isVisible()) {
      throw new Error('Assessment modal should NOT auto-popup for existing players on reload');
    }
    if (await page.getByTestId('daily-goal-modal').isVisible()) {
      throw new Error('Daily goal modal should NOT auto-popup across days');
    }
    const persistedTopicPill = (await page.getByTestId('btn-daily-goal').textContent()).trim();
    if (persistedTopicPill !== '🎯 主題') {
      throw new Error(`Expected short topic pill "🎯 主題", got: ${persistedTopicPill}`);
    }
    // Re-open topic modal to verify previously selected topics are still shown and editable
    await page.getByTestId('btn-daily-goal').click();
    await page.getByTestId('daily-goal-modal').waitFor();
    const travelPressed = await page.getByTestId('daily-goal-topic-travel').getAttribute('aria-pressed');
    const techPressed = await page.getByTestId('daily-goal-topic-tech').getAttribute('aria-pressed');
    if (travelPressed !== 'true' || techPressed !== 'true') {
      throw new Error(`Expected persisted topics travel & tech to be selected, got travel=${travelPressed}, tech=${techPressed}`);
    }
    await page.getByTestId('btn-save-daily-goal').click();
    await page.waitForTimeout(150);

    // Run a quick battle to reach settlement modal and verify topic count display
    await page.getByTestId('btn-start-adventure').click();
    await page.getByTestId('battle-screen').waitFor();
    for (let step = 0; step < 80; step++) {
      const resultVisible = await page.getByTestId('battle-result-modal').isVisible();
      if (resultVisible) break;
      const optVisible = await page.locator('.opt-btn:not(.eliminated)').first().isVisible();
      if (optVisible) {
        await page.locator('.opt-btn:not(.eliminated)').first().click();
        await page.waitForTimeout(250);
        continue;
      }
      const matchVisible = await page.getByTestId('matching-board').isVisible();
      if (matchVisible) {
        const nextLeft = page.locator('[data-match-left]:not([disabled])').first();
        if (await nextLeft.isVisible()) {
          const id = await nextLeft.getAttribute('data-match-left');
          if (id) {
            await nextLeft.click();
            await page.locator(`[data-match-right="${id}"]:not([disabled])`).click();
          }
        }
        await page.waitForTimeout(200);
        continue;
      }
      const spellBtn = page.locator('.spell-tile:not([disabled])').first();
      if (await spellBtn.isVisible()) {
        await spellBtn.click();
        await page.waitForTimeout(120);
        continue;
      }
      await page.waitForTimeout(250);
    }
    await page.getByTestId('battle-result-modal').waitFor();
    const topicResultText = await page.getByTestId('battle-result-topic-count').textContent();
    if (!topicResultText.includes('今日主題') || !topicResultText.includes('已學')) {
      throw new Error(`Expected battle result topic count, got: ${topicResultText}`);
    }
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'battle-result-390x844.png') });
    await page.getByTestId('btn-battle-finish').click();

    if (errors.length > 0) throw new Error(`Console/Page errors: ${errors.join('; ')}`);

    // Verify offline/online transition updates character-sync-status, and test hidden developer mode
    await page.getByTestId('btn-hero-profile').click();
    await context.setOffline(true);
    await page.waitForTimeout(200);
    const syncTextOffline = await page.getByTestId('character-sync-status').textContent();
    if (!syncTextOffline.includes('離線')) throw new Error(`Expected offline sync status, got: ${syncTextOffline}`);
    await context.setOffline(false);
    await page.waitForTimeout(200);
    const syncTextBack = await page.getByTestId('character-sync-status').textContent();
    if (!syncTextBack.includes('本機')) throw new Error(`Expected local sync status after reconnect, got: ${syncTextBack}`);

    // Character modal: when not signed in, Google login button is visible & clicking Sync Now guides login
    await page.getByTestId('btn-character-google-login').waitFor();
    await page.getByTestId('btn-character-sync-now').click();
    await page.getByTestId('character-sync-guide').waitFor();
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'character-google-login-guide-390x844.png') });

    // Hidden developer mode: tapping hero-name-row must NOT open dev-panel; tapping dev-shield-trigger 7 times opens it
    if ((await page.getByTestId('dev-panel').count()) > 0) {
      throw new Error('dev-panel must not be visible before 7 taps');
    }
    for (let t = 0; t < 7; t++) {
      await page.getByTestId('hero-name-row').click();
    }
    if ((await page.getByTestId('dev-panel').count()) > 0) {
      throw new Error('dev-panel must NOT open when tapping hero-name-row');
    }
    for (let t = 0; t < 6; t++) {
      await page.getByTestId('dev-shield-trigger').click();
    }
    if ((await page.getByTestId('dev-panel').count()) > 0) {
      throw new Error('dev-panel must not open after only 6 taps on shield');
    }
    await page.getByTestId('dev-shield-trigger').click();
    await page.getByTestId('dev-panel').waitFor();
    if (!(await page.getByTestId('btn-dev-clear-cloud').isDisabled())) {
      throw new Error('btn-dev-clear-cloud must be disabled when not signed in');
    }
    await page.screenshot({ path: resolve(SCREENSHOT_DIR, 'dev-panel-shield-390x844.png') });

    // Test dev logout (preserves local save)
    await page.getByTestId('btn-dev-logout').click();
    await page.getByTestId('dev-notice').waitFor();

    // Test dev reset local save with 2nd confirmation & cancel
    await page.getByTestId('btn-dev-reset-local').click();
    await page.getByTestId('dev-reset-confirm-box').waitFor();
    await page.getByTestId('btn-dev-cancel-reset').click();
    if ((await page.getByTestId('dev-reset-confirm-box').count()) > 0) {
      throw new Error('Cancel should close reset confirmation box');
    }

    // Seed legacy save keys to verify reset cleans ALL save keys
    await page.evaluate(() => {
      localStorage.setItem('toeic_rpg_save', JSON.stringify({ name: 'LegacyHero', stage: 2 }));
      localStorage.setItem('dan_zi_yong_zhe_save', JSON.stringify({ name: 'LegacyHero2', stage: 3 }));
      localStorage.setItem('english_fight_save', JSON.stringify({ name: 'LegacyHero3', stage: 4 }));
    });

    // Confirm local reset -> returns to welcome screen and clears all save keys
    await page.getByTestId('btn-dev-reset-local').click();
    await page.getByTestId('btn-dev-confirm-reset').click();
    await page.getByTestId('welcome-screen').waitFor();

    const remainingKeys = await page.evaluate(() => {
      const keys = ['toeic_rpg_v2_store', 'toeic_rpg_save', 'dan_zi_yong_zhe_save', 'english_fight_save'];
      return keys.filter((k) => localStorage.getItem(k) !== null);
    });
    if (remainingKeys.length > 0) {
      throw new Error(`Expected all save keys cleared after reset, remaining: ${remainingKeys.join(', ')}`);
    }

    // Reload after reset -> still shows welcome screen
    await page.reload();
    await page.getByTestId('welcome-screen').waitFor();

    // Test offline Google login error display on Welcome Screen
    await context.setOffline(true);
    await page.getByTestId('btn-welcome-google').click();
    const offlineAuthErr = await page.getByTestId('welcome-auth-error').textContent();
    if (!offlineAuthErr?.includes('離線')) {
      throw new Error(`Expected offline Google login error, got: ${offlineAuthErr}`);
    }
    await context.setOffline(false);
    await page.waitForTimeout(100);

    // Guest login after reset -> opens character creation
    await page.getByTestId('btn-welcome-guest').click();
    await page.getByTestId('input-hero-name').waitFor();

    console.log('ALL E2E CHECKS PASSED!');
  } finally {
    await browser.close();
    server.kill();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
