import { chromium } from 'playwright';
import { spawn } from 'node:child_process';

const PORT = 4173;
const URL = `http://localhost:${PORT}/`;

function startPreview() {
  return new Promise((resolve, reject) => {
    const proc = spawn('npx.cmd', ['vite', 'preview', '--port', String(PORT), '--strictPort'], {
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: true,
    });
    const timer = setTimeout(() => reject(new Error('Preview server timeout')), 15000);
    proc.stdout.on('data', (d) => {
      const s = d.toString();
      if (s.includes(String(PORT))) {
        clearTimeout(timer);
        resolve(proc);
      }
    });
    proc.stderr.on('data', (d) => {
      // ignore non-fatal warnings
    });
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
  const server = await startPreview();
  const browser = await chromium.launch({ headless: true, channel: 'msedge' }).catch(() =>
    chromium.launch({ headless: true, channel: 'chrome' })
  );
  const errors = [];

  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console.error: ${msg.text()}`);
    });
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));

    await page.goto(URL, { waitUntil: 'networkidle' });

    // 1. Character Creation
    await page.getByTestId('character-modal').waitFor();
    await page.getByTestId('input-hero-name').fill('測試勇者');
    await page.getByTestId('btn-gender-female').click();
    await page.getByTestId('btn-save-character').click();
    await assertOneScreen(page, 'Home 390x844', 390, 844);

    // 2. Login & Share Code
    await page.getByTestId('btn-login-share').click();
    await page.getByTestId('btn-claim-login').click();
    await page.getByTestId('input-friend-code').fill('FRIEND99');
    await page.getByTestId('btn-redeem-code').click();
    const shareMsg = await page.getByTestId('share-msg').textContent();
    console.log('Share redeem msg:', shareMsg);
    await page.locator('.modal-close').click();

    // 3. Shop & Equipment
    await page.getByTestId('btn-shop').click();
    await page.getByTestId('btn-buy-x_lucky_clover').click();
    await page.locator('.modal-close').click();

    await page.getByTestId('dock-equip-weapon').click();
    await page.getByTestId('equipment-modal').waitFor();
    await page.getByTestId('btn-enhance-w_wood_sword').click();
    await page.locator('.modal-close').click();

    // 4. Codex, WrongPool, Boss, Daily, Settings
    for (const btnId of ['btn-codex', 'btn-wrong-pool', 'btn-daily', 'btn-boss-entry', 'btn-settings']) {
      await page.getByTestId(btnId).click();
      await page.locator('.modal-close').click();
    }

    // 5. Switch to short viewport 390x660 and enter Battle
    await page.setViewportSize({ width: 390, height: 660 });
    await assertOneScreen(page, 'Home 390x660', 390, 660);

    await page.getByTestId('btn-start-adventure').click();
    await page.getByTestId('battle-screen').waitFor();
    await assertOneScreen(page, 'Battle Vocab 390x660', 390, 660);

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

    // Retreat back to map
    await page.getByTestId('btn-retreat').click();
    await page.getByTestId('map-scroll').waitFor();

    // Check 0 console errors & no broken <img>
    const brokenImgs = await page.evaluate(() =>
      Array.from(document.querySelectorAll('img')).filter((img) => !img.complete || img.naturalWidth === 0).length
    );
    if (brokenImgs > 0) throw new Error(`Found ${brokenImgs} broken images`);
    if (errors.length > 0) throw new Error(`Console/Page errors: ${errors.join('; ')}`);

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
