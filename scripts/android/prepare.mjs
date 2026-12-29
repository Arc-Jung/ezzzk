import { access, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../../', import.meta.url));
const version = '159.0.8154.112';
const homepageUrl = 'https://chzzk.naver.com/lives';
const publicKey =
  'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA0097YCf2gago7GtnHxeAoEf0h+m1IzuhJkr4k3rJPpBBUl3/DO1t8vGNnS83eNXcxhvJTWA/CbMMsAS70/PGXRoY1yy/KuZEYS4BvWUS8cFSq4o7WRp+IoIh8g4PytM6La+UBjCz9LWa6ujZAw/yhDIkrMOurFMSXqrfuQNdXR86I128UYt0ZvjIKJMhUWST7c7+PBPojIDbdyaypGMqEIjFMZhKcfEI3aLprKaOxQckrkAAOHXD76ESGRTaBL8016YSD+14nWYg0wkedIF+gn/d7JG1j7FClxbbJ1TpQMUpQ0M355T+aN2l7iIbVc2mNabQe7Bhszh1bfE2bfTPAwIDAQAB';
const source = process.argv[2];
if (!source) throw new Error('Usage: node scripts/android/prepare.mjs /path/to/chromium/src');
const checkout = resolve(source);
const versionText = await readFile(join(checkout, 'chrome/VERSION'), 'utf8');
const actualVersion = [...versionText.matchAll(/^(?:MAJOR|MINOR|BUILD|PATCH)=(\d+)$/gm)]
  .map((match) => match[1])
  .join('.');
if (actualVersion !== version)
  throw new Error(`Expected Chromium ${version}, got ${actualVersion}`);

const resources = 'chrome/browser/resources';
const android = 'chrome/android/java';
const titanium = await access(join(checkout, `${android}/res_titanium_base`)).then(
  () => true,
  (error) => {
    if (error.code === 'ENOENT') return false;
    throw error;
  },
);
const iconResources = titanium ? 'res_titanium_base' : 'res_chromium_base';
const changes = new Map();
async function replace(file, before, after) {
  const text = changes.get(file) ?? (await readFile(join(checkout, file), 'utf8'));
  if (text.includes(after)) return;
  if (text.split(before).length !== 2) throw new Error(`Chromium source changed: ${file}`);
  changes.set(file, text.replace(before, after));
}
async function replaceSection(file, start, end, replacement) {
  const text = changes.get(file) ?? (await readFile(join(checkout, file), 'utf8'));
  const startIndex = text.indexOf(start);
  const endIndex = text.indexOf(end, startIndex + start.length);
  if (startIndex < 0 || endIndex < 0 || text.indexOf(start, startIndex + 1) >= 0) {
    throw new Error(`Chromium source changed: ${file}`);
  }
  if (text.slice(startIndex, endIndex) === replacement) return;
  changes.set(file, text.slice(0, startIndex) + replacement + text.slice(endIndex));
}

const dist = join(root, 'dist');
const manifest = JSON.parse(await readFile(join(dist, 'manifest.json'), 'utf8'));
if (manifest.manifest_version !== 3 || !manifest.background?.service_worker) {
  throw new Error('Build the Manifest V3 extension with yarn build first');
}
const hosts = ['*://chzzk.naver.com/*', '*://m.chzzk.naver.com/*'];
if (
  manifest.permissions?.join(',') !== 'storage' ||
  manifest.host_permissions?.length ||
  manifest.optional_permissions?.length ||
  manifest.optional_host_permissions?.length ||
  manifest.externally_connectable ||
  manifest.content_scripts?.some(({ matches }) => matches.some((host) => !hosts.includes(host))) ||
  manifest.web_accessible_resources?.some(
    ({ matches, extension_ids: ids }) =>
      ids?.length || matches?.some((host) => !hosts.includes(host)),
  )
) {
  throw new Error('Review changes to the bundled extension permissions');
}
manifest.key = publicKey;
manifest.content_scripts.push({
  matches: ['https://chzzk.naver.com/*', 'https://m.chzzk.naver.com/*'],
  js: ['chzzk-start.js'],
  run_at: 'document_idle',
});

const files = (await readdir(dist, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile())
  .map((entry) => resolve(entry.parentPath, entry.name).slice(dist.length + 1))
  .filter((file) => !file.startsWith('.'))
  .concat('chzzk-start.js')
  .sort();
const includes = files.map((file, index) => {
  if (!/^[a-zA-Z0-9._/-]+$/.test(file)) throw new Error(`Unsupported resource path: ${file}`);
  const id = file === 'manifest.json' ? 'MANIFEST' : `FILE_${index}`;
  return `  <include name="IDR_EZZZK_${id}" file="ezzzk/${file}" type="BINDATA" />`;
});
for (const script of [
  manifest.background.service_worker,
  ...manifest.content_scripts.flatMap((e) => e.js),
]) {
  if (!files.includes(script)) throw new Error(`Missing extension script: ${script}`);
}

await replace(
  `${resources}/component_extension_resources.grd`,
  '    <includes>\n',
  '    <includes>\n      <if expr="is_android">\n        <part file="ezzzk_resources.grdp" />\n      </if>\n',
);
await replace(
  `${resources}/BUILD.gn`,
  '    # Some resources within component_extension_resources.grd are generated at',
  `    if (is_android) {\n      inputs += read_file("ezzzk_inputs.json", "json")\n    }\n\n    # Some resources within component_extension_resources.grd are generated at`,
);
await replace(
  'chrome/browser/extensions/component_extensions_allowlist/allowlist.cc',
  '    case IDR_GLIC_EXTENSION_MANIFEST:\n',
  '#if BUILDFLAG(IS_ANDROID)\n    case IDR_EZZZK_MANIFEST:\n#endif\n    case IDR_GLIC_EXTENSION_MANIFEST:\n',
);
const loader = 'chrome/browser/extensions/component_loader.cc';
const loaderEntry = `  if (should_disable_background_extensions) {
    return;
  }

  if (!skip_session_components) {
#if BUILDFLAG(IS_CHROMEOS)
    Add(IDR_ECHO_MANIFEST,`;
await replace(
  loader,
  loaderEntry,
  loaderEntry.replace(
    '#if BUILDFLAG(IS_CHROMEOS)',
    '#if BUILDFLAG(IS_ANDROID)\n    Add(IDR_EZZZK_MANIFEST, base::FilePath(FILE_PATH_LITERAL("ezzzk")));\n#endif\n#if BUILDFLAG(IS_CHROMEOS)',
  ),
);
const activity = `${android}/src/org/chromium/chrome/browser/ChromeTabbedActivity.java`;
for (const [anchor, addition] of [
  ['import android.content.Context;\n', 'import android.content.SharedPreferences;\n'],
  [
    'import org.chromium.components.browser_ui.share.ShareParams;\n',
    'import org.chromium.components.browser_ui.site_settings.WebsitePreferenceBridge;\n',
  ],
  [
    'import org.chromium.components.browser_ui.widget.gesture.BackPressHandler;\n',
    'import org.chromium.components.content_settings.ContentSetting;\nimport org.chromium.components.content_settings.ContentSettingsType;\n',
  ],
]) {
  await replace(activity, anchor, anchor + addition);
}
await replace(
  activity,
  '        UrlConstantResolver urlConstantResolver = UrlConstantResolverFactory.getForProfile(profile);\n',
  `        UrlConstantResolver urlConstantResolver = UrlConstantResolverFactory.getForProfile(profile);
        if (!incognito) {
            SharedPreferences ezzzkPrefs = getSharedPreferences("ezzzk", Context.MODE_PRIVATE);
            SharedPreferences.Editor seedEditor = ezzzkPrefs.edit();
            for (String host : new String[] {"chzzk.naver.com", "m.chzzk.naver.com"}) {
                String seededKey = "desktop_site_seeded_" + host;
                if (!ezzzkPrefs.getBoolean(seededKey, false)) {
                    boolean alreadySeededLegacyHost =
                            host.equals("chzzk.naver.com")
                                    && ezzzkPrefs.getBoolean("desktop_site_seeded", false);
                    if (!alreadySeededLegacyHost) {
                        GURL chzzk = new GURL("https://" + host + "/");
                        WebsitePreferenceBridge.setContentSettingDefaultScope(
                                profile, ContentSettingsType.REQUEST_DESKTOP_SITE,
                                chzzk, chzzk, ContentSetting.ALLOW);
                    }
                    seedEditor.putBoolean(seededKey, true);
                }
            }
            seedEditor.putBoolean("desktop_site_seeded", true).apply();
        }
`,
);
await replace(
  activity,
  '        super.onStartWithNative();\n\n        if (ChromeFeatureList.isEnabled(ChromeFeatureList.GLIC_BACKGROUND_ACTUATION)) {\n',
  `        super.onStartWithNative();

        if (!isIncognitoWindow()) {
            HomepageManager.getInstance().setHomepageSelection(false, false, new GURL("${homepageUrl}"));
        }

        if (ChromeFeatureList.isEnabled(ChromeFeatureList.GLIC_BACKGROUND_ACTUATION)) {
`,
);
await replace(
  activity,
  `        HomepageManager homepageManager = HomepageManager.getInstance();
        if (!incognito) {
            homepageManager.setHomepageSelection(false, false, new GURL("${homepageUrl}"));
        }
        GURL homepageGurl = homepageManager.getHomepageGurlForZeroTabs(incognito);
`,
  '        GURL homepageGurl = HomepageManager.getInstance().getHomepageGurlForZeroTabs(incognito);\n',
);
await replaceSection(
  activity,
  '        // Migrate legacy NTP URLs (chrome://newtab) to the newer format\n',
  '        getTabCreator(incognito).launchUrl(url, TabLaunchType.FROM_STARTUP);\n',
  `        // Migrate legacy NTP URLs (chrome://newtab) to the newer format
        // (chrome-native://newtab).
        if (homepageGurl.isEmpty() || UrlUtilities.isNtpUrl(homepageGurl)) {
            url = incognito
                    ? urlConstantResolver.getNtpUrl()
                    : "${homepageUrl}?ezzzk-start=1";
        } else {
            url = homepageGurl.getSpec();
            if (!incognito && "${homepageUrl}".equals(url)) {
                url += "?ezzzk-start=1";
            }
        }
`,
);
await replace(
  `${android}/AndroidManifest.xml`,
  '        android:label="{% block application_label %}@string/app_name{% endblock %}"',
  '        android:label="{% block application_label %}이지직{% endblock %}"',
);
await replace(
  `${android}/src/org/chromium/chrome/browser/init/ProcessInitializationHandler.java`,
  'private static final String DEV_TOOLS_SERVER_SOCKET_PREFIX = "chrome";',
  'private static final String DEV_TOOLS_SERVER_SOCKET_PREFIX = "ezzzk_preview";',
);

const adaptiveIcon = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@android:color/black" />
    <foreground android:drawable="@mipmap/layered_app_icon" />
</adaptive-icon>
`;
for (const name of ['ic_launcher.xml', 'ic_launcher_round.xml']) {
  changes.set(`${android}/res_base/drawable/${name}`, adaptiveIcon);
}
if (titanium) {
  await replace(
    `${android}/${iconResources}/values/channel_constants.xml`,
    '<string name="app_name" translatable="false">Titanium</string>',
    '<string name="app_name" translatable="false">이지직</string>',
  );
}
const logo = await readFile(join(root, 'public/icons/logo.svg'), 'utf8');
for (const file of [
  'chrome/browser/ui/android/toolbar/java/res/layout/toolbar_phone.xml',
  'chrome/browser/ui/android/toolbar/java/res/layout/toolbar_tablet.xml',
]) {
  const text = changes.get(file) ?? (await readFile(join(checkout, file), 'utf8'));
  const start = text.indexOf('<org.chromium.chrome.browser.toolbar.home_button.HomeButton');
  const end = text.indexOf('/>', start);
  if (
    start < 0 ||
    end < 0 ||
    text.indexOf('<org.chromium.chrome.browser.toolbar.home_button.HomeButton', start + 1) >= 0
  ) {
    throw new Error(`Chromium source changed: ${file}`);
  }
  const button = text.slice(start, end);
  const icon = '@drawable/ezzzk_home_icon';
  if (
    !button.includes(`android:src="${icon}"`) &&
    !button.includes('android:src="@drawable/ic_home_24dp"')
  ) {
    throw new Error(`Chromium home icon changed: ${file}`);
  }
  const updatedButton = button
    .replace('android:src="@drawable/ic_home_24dp"', `android:src="${icon}"`)
    .replace(/\s*app:tint="@color\/default_icon_color_tint_list"/, '');
  changes.set(file, text.slice(0, start) + updatedButton + text.slice(end));
}
const browser = await chromium.launch({ channel: 'chromium' });
try {
  const page = await browser.newPage();
  for (const [density, scale] of Object.entries({
    mdpi: 1,
    hdpi: 1.5,
    xhdpi: 2,
    xxhdpi: 3,
    xxxhdpi: 4,
  })) {
    for (const [name, size, art] of [
      ['app_icon', 48, 48],
      ['layered_app_icon', 108, 62],
      ['ezzzk_home_icon', 24, 24],
    ]) {
      await page.setViewportSize({ width: size * scale, height: size * scale });
      await page.setContent(
        `<style>body{margin:0;display:grid;place-items:center;height:100vh}svg{width:${art * scale}px;height:${art * scale}px}</style>${logo}`,
      );
      changes.set(
        name === 'ezzzk_home_icon'
          ? `chrome/browser/ui/android/toolbar/java/res/drawable-${density}/${name}.png`
          : `${android}/${iconResources}/mipmap-${density}/${name}.png`,
        await page.screenshot({ omitBackground: true }),
      );
    }
  }
} finally {
  await browser.close();
}

changes.set(
  `${resources}/ezzzk_resources.grdp`,
  `<grit-part>\n${includes.join('\n')}\n</grit-part>\n`,
);
changes.set(
  `${resources}/ezzzk_inputs.json`,
  JSON.stringify(['ezzzk_resources.grdp', ...files.map((file) => `ezzzk/${file}`)], null, 2),
);
for (const file of files) {
  const contents =
    file === 'manifest.json'
      ? JSON.stringify(manifest, null, 2) + '\n'
      : await readFile(
          file === 'chzzk-start.js'
            ? new URL('./chzzk-start.js', import.meta.url)
            : join(dist, file),
        );
  changes.set(`${resources}/ezzzk/${file}`, contents);
}
for (const [file, contents] of changes) {
  const destination = join(checkout, file);
  const previous = await readFile(destination).catch((error) => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  const next = typeof contents === 'string' ? Buffer.from(contents) : contents;
  if (previous?.equals(next)) continue;
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, next);
}
console.log(`Chromium ${version}: bundled ezzzk ${manifest.version} (${files.length} files)`);
