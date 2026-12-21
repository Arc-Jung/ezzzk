import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium } from 'playwright';

const [apk, serial, live, duration = '1800'] = process.argv.slice(2);
const seconds = Number(duration);
if (
  !apk ||
  !serial ||
  (live !== 'auto' && !/^https:\/\/chzzk\.naver\.com\/live\/[a-f\d]{16,64}$/i.test(live ?? '')) ||
  !Number.isInteger(seconds) ||
  seconds < 10
) {
  throw new Error(
    'Usage: node scripts/android/verify-apk.mjs <apk> <adb-serial> <chzzk-live-url|auto> [seconds=1800]',
  );
}
const app = 'io.github.arcjung.ezzzk.preview';
const sdk =
  process.env.ANDROID_HOME ??
  process.env.ANDROID_SDK_ROOT ??
  join(homedir(), 'Library/Android/sdk');
const reportDir = resolve('etc/tmp/android-apk');
mkdirSync(reportDir, { recursive: true });
const reportPath = resolve(
  reportDir,
  `playback-${serial.replace(/[^a-zA-Z0-9_.-]/g, '_')}-${Date.now()}.json`,
);
const report = { device: {}, seconds, installed: false, samples: [], passed: false };
function save() {
  writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n');
}

const adb = (...args) =>
  execFileSync('adb', ['-s', serial, ...args], { encoding: 'utf8', timeout: 120000 }).trim();
async function within(operation, milliseconds, message) {
  const deadline = new AbortController();
  try {
    return await Promise.race([
      operation,
      delay(milliseconds, undefined, { signal: deadline.signal }).then(() => {
        throw new Error(message);
      }),
    ]);
  } finally {
    deadline.abort();
  }
}

async function startPlayback(page, timeout) {
  const play = page
    .locator('#live_player_layout')
    .getByRole('button', { name: '재생', exact: true })
    .first();
  const deadline = performance.now() + timeout;
  let clicked = false;
  while (performance.now() < deadline) {
    const ready = await within(
      page.evaluate(() => {
        const video = Array.from(
          document.querySelectorAll('#live_player_layout .pzp-pc--onlive video'),
        ).find((item) => item.videoWidth > 0 && !item.paused && item.readyState >= 2);
        if (!video || document.hidden) return false;
        const state = { video, chat: null, interruptions: 0 };
        window.__ezzzkPreviewPlayback = state;
        for (const event of ['pause', 'waiting', 'ended']) {
          video.addEventListener(event, () => state.interruptions++);
        }
        document.addEventListener('visibilitychange', () => {
          if (document.hidden) state.interruptions++;
        });
        return true;
      }),
      5000,
      'Live playback readiness check timed out',
    );
    if (ready) return;
    if (!clicked && (await within(play.isVisible(), 5000, 'Play button check timed out'))) {
      clicked = await play.click({ timeout: 1500 }).then(
        () => true,
        () => false,
      );
    }
    await delay(500);
  }
  throw new Error('The live player did not start within the readiness window');
}

async function sampleWithin(page) {
  return within(
    page.evaluate(() => {
      const state = window.__ezzzkPreviewPlayback;
      const video = state.video;
      const overlay = document.getElementById('cm-chat-subtitle');
      const style = overlay && getComputedStyle(overlay);
      const bounds = overlay?.getBoundingClientRect();
      const frames = video.getVideoPlaybackQuality();
      const rows = Array.from(overlay?.querySelectorAll('.cm-subtitle-message') ?? []);
      const chat = JSON.stringify(
        rows.map((row) => [
          row.textContent,
          Array.from(row.querySelectorAll('img'), (image) => image.alt),
        ]),
      );
      const chatChanged = state.chat !== null && rows.length > 0 && chat !== state.chat;
      state.chat = chat;
      return {
        playing:
          !document.hidden &&
          video.isConnected &&
          !!video.closest('#live_player_layout .pzp-pc--onlive') &&
          !video.paused &&
          video.readyState >= 2,
        videoTime: video.currentTime,
        interruptions: state.interruptions,
        totalFrames: frames.totalVideoFrames,
        droppedFrames: frames.droppedVideoFrames,
        overlayVisible:
          !!overlay &&
          !overlay.hidden &&
          style.display !== 'none' &&
          style.visibility !== 'hidden' &&
          bounds.width > 0 &&
          bounds.height > 0 &&
          bounds.right > 0 &&
          bounds.bottom > 0 &&
          bounds.left < innerWidth &&
          bounds.top < innerHeight,
        chatRows: rows.length,
        chatChanged,
      };
    }),
    5000,
    'Playback sample timed out',
  );
}
let forward;
let page;
try {
  const tools = join(sdk, 'build-tools');
  const version = readdirSync(tools)
    .filter((name) => /^\d+(\.\d+)+$/.test(name))
    .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))[0];
  if (!version) throw new Error('Android SDK build-tools are missing');
  const badging = execFileSync(join(tools, version, 'aapt'), ['dump', 'badging', resolve(apk)], {
    encoding: 'utf8',
    timeout: 10000,
  });
  if (!badging.startsWith(`package: name='${app}'`))
    throw new Error('Expected the Ezzzk preview package');
  report.apk = badging.split('\n')[0];
  report.device = {
    serial,
    model: adb('shell', 'getprop', 'ro.product.model'),
    android: adb('shell', 'getprop', 'ro.build.version.release'),
    abi: adb('shell', 'getprop', 'ro.product.cpu.abi'),
    avd: serial.startsWith('emulator-') ? adb('emu', 'avd', 'name').split(/\r?\n/)[0] : null,
  };
  if (
    !adb('install', '-r', resolve(apk)).includes('Success') ||
    !adb('shell', 'pm', 'path', app).startsWith('package:')
  ) {
    throw new Error('The Ezzzk preview APK was not installed');
  }
  report.installed = true;
  save();
  adb('shell', 'am', 'force-stop', app);
  const activity = adb(
    'shell',
    'cmd',
    'package',
    'resolve-activity',
    '--brief',
    '-a',
    'android.intent.action.MAIN',
    '-c',
    'android.intent.category.LAUNCHER',
    app,
  )
    .split(/\r?\n/)
    .at(-1);
  if (!activity?.startsWith(`${app}/`)) throw new Error('Ezzzk launcher activity is missing');
  adb('shell', 'am', 'start', '-W', '-n', activity);
  forward = adb('forward', 'tcp:0', 'localabstract:ezzzk_preview_devtools_remote');
  const endpoint = `http://127.0.0.1:${forward}`;
  for (let attempt = 0; attempt < 30; attempt++) {
    const response = await fetch(`${endpoint}/json/version`, {
      signal: AbortSignal.timeout(1000),
    }).catch(() => null);
    if (response?.ok) break;
    if (attempt === 29) {
      const onboarding = adb('shell', 'dumpsys', 'activity', 'activities')
        .split(/\r?\n/)
        .some((line) => line.includes(`${app}/`) && /FirstRunActivity\b/.test(line));
      throw new Error(
        onboarding
          ? 'The Ezzzk first-run activity is still open'
          : 'Ezzzk did not open a DevTools socket after launch',
      );
    }
    await delay(1000);
  }
  const browser = await chromium.connectOverCDP(endpoint, { timeout: 10000 });
  const session = await browser.newBrowserCDPSession();
  const { processInfo } = await session.send('SystemInfo.getProcessInfo');
  const appPids = adb('shell', 'pidof', app).split(/\s+/);
  if (!processInfo.some(({ id, type }) => type === 'browser' && appPids.includes(String(id)))) {
    throw new Error('DevTools is connected to a different Android browser');
  }
  const [context] = browser.contexts();
  page = await context.newPage();
  await page.bringToFront();
  let channels = [live];
  if (live === 'auto') {
    await page.goto('https://chzzk.naver.com/', { waitUntil: 'domcontentloaded' });
    const links = page.locator('a[href^="/live/"]');
    await links.first().waitFor({ state: 'attached', timeout: 30000 });
    channels = await links.evaluateAll((anchors) =>
      [...new Set(anchors.map((anchor) => anchor.href))]
        .filter((href) => /^https:\/\/chzzk\.naver\.com\/live\/[a-f\d]{16,64}$/i.test(href))
        .slice(0, 4),
    );
  }
  report.attempts = [];
  for (const channel of channels) {
    try {
      await page.goto(channel, { waitUntil: 'domcontentloaded' });
      await startPlayback(page, live === 'auto' ? 45000 : 120000);
      await page.locator('#cm-settings-button').waitFor({ state: 'attached', timeout: 45000 });
      const toggle = page.locator(
        '#cm-chat-subtitle-button:is([aria-pressed="true"], [aria-pressed="false"])',
      );
      await toggle.waitFor({ state: 'attached', timeout: 25000 });
      await toggle.evaluate((button) => {
        if (button.getAttribute('aria-pressed') === 'false') button.click();
      });
      await page.locator('#cm-chat-subtitle').waitFor({ state: 'visible', timeout: 25000 });
      await within(
        page.evaluate(() => {
          window.__ezzzkPreviewPlayback.interruptions = 0;
        }),
        5000,
        'Could not start the timed playback window',
      );
      report.channel = channel;
      break;
    } catch (error) {
      report.attempts.push({
        channel,
        error: error instanceof Error ? error.message : String(error),
      });
      save();
    }
  }
  if (!report.channel) throw new Error('No test channel started reading video and overlay');

  const start = performance.now();
  report.startedAt = new Date().toISOString();
  const intervals = Math.ceil(seconds / 10);
  for (let index = 0; index <= intervals; index++) {
    await delay(
      Math.max(0, Math.ceil(start + Math.min(index * 10, seconds) * 1000 - performance.now())),
    );
    const sample = await sampleWithin(page);
    report.samples.push({ elapsed: (performance.now() - start) / 1000, ...sample });
    save();
  }
  report.endedAt = new Date().toISOString();
  const chatUpdates = report.samples.filter(({ chatChanged }) => chatChanged).length;
  report.chatUpdates = chatUpdates;
  const playbackPassed =
    report.samples.at(-1).elapsed >= seconds &&
    chatUpdates > 0 &&
    report.samples.every((sample, index, all) => {
      if (!sample.playing || !sample.overlayVisible || sample.interruptions > 0) return false;
      if (index === 0) return true;
      const previous = all[index - 1];
      const gap = sample.elapsed - previous.elapsed;
      const displayedFrames = sample.totalFrames - sample.droppedFrames;
      const previousDisplayedFrames = previous.totalFrames - previous.droppedFrames;
      return (
        gap <= 12 &&
        sample.videoTime - previous.videoTime >= gap * 0.8 &&
        displayedFrames > previousDisplayedFrames
      );
    });
  if (!playbackPassed) throw new Error('Could not verify uninterrupted playback and updating chat');

  const screenshot = execFileSync('adb', ['-s', serial, 'exec-out', 'screencap', '-p'], {
    timeout: 15000,
    maxBuffer: 32 * 1024 * 1024,
  });
  if (!screenshot.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) {
    throw new Error('Android did not return a PNG screenshot');
  }
  report.screenshot = reportPath.replace(/\.json$/, '.png');
  writeFileSync(report.screenshot, screenshot);
  report.passed = true;
} catch (error) {
  report.error = error instanceof Error ? error.message : String(error);
  process.exitCode = 1;
} finally {
  if (page) {
    try {
      await within(page.close(), 5000, 'Could not close the playback test tab');
    } catch (error) {
      report.cleanupError = error.message;
      report.passed = false;
      process.exitCode = 1;
    }
  }
  if (forward) {
    try {
      adb('forward', '--remove', `tcp:${forward}`);
    } catch (error) {
      report.adbCleanupError = error.message;
      report.passed = false;
      process.exitCode = 1;
    }
  }
  save();
  console.log(`${report.passed ? 'PASS' : 'FAIL'}: ${reportPath}`);
}
// Keep the app and its other tabs open after saving the report.
process.exit(process.exitCode ?? 0);
