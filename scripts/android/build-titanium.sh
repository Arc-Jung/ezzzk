#!/usr/bin/env bash
set -euo pipefail

if [[ $# != 1 ]]; then
  printf 'Usage: bash scripts/android/build-titanium.sh /path/to/separate-workspace\n' >&2
  exit 2
fi
project=$(cd "$(dirname "$0")/../.." && pwd)
mkdir -p "$1"
workspace=$(cd "$1" && pwd)
if [[ "$workspace" == *[[:space:]]* ]]; then
  printf 'Titanium upstream scripts require a workspace path without spaces.\n' >&2
  exit 2
fi

version=159.0.8154.112
titanium_revision=f568918e11e8265748d9c8f172c0d3dc74ef86f5
chromium_revision=320e043c27115e490236803d38a3bac84239eff5
titanium="$workspace/titanium-upstream"
checkout="$workspace/chromium/src"
mkdir -p "$workspace/chromium"

if [[ ! -d "$titanium/.git" ]]; then
  git clone --depth 1 --branch "v$version" \
    https://github.com/jqssun/android-titanium-browser.git "$titanium"
fi
test "$(git -C "$titanium" rev-parse HEAD)" = "$titanium_revision"
git -C "$titanium" submodule update --init --depth 1 vanadium

if [[ ! -d "$checkout/.git" ]]; then
  git clone --depth 1 --branch "$version" \
    https://chromium.googlesource.com/chromium/src.git "$checkout"
fi

export GIT_COMMITTER_NAME='Ezzzk build'
export GIT_COMMITTER_EMAIL='build@ezzzk.invalid'
if [[ ! -s "$workspace/vanadium-applied" ]]; then
  test "$(git -C "$checkout" rev-parse HEAD)" = "$chromium_revision"
  python3 - "$titanium" "$workspace" <<'PY'
from pathlib import Path
import re
import sys

upstream, workspace = map(Path, sys.argv[1:])
staged = workspace / "vanadium-patches"
staged.mkdir(exist_ok=True)
# Match the patch exclusions in Titanium's pinned common.sh.
excluded = re.compile(
    r"trichrome-(apk-build-targets|browser-apk-targets)\.patch$|"
    r"(detailed|supported)-language|javascript-optimizer-(site-setting|settings-UI)\.patch$|"
    r"component-updates\.patch$|pdf|PDF|for-content-public|toolbar-button|configs-from-config-app|"
    r"config-app-parsing|new-tab-card|predictive-back"
)
for patch in sorted((upstream / "vanadium/patches").glob("*.patch")):
    if not excluded.search(patch.name):
        data = patch.read_bytes()
        for old, new in ((b"VANADIUM", b"TITANIUM"), (b"Vanadium", b"Titanium"), (b"vanadium", b"titanium")):
            data = data.replace(old, new)
        (staged / patch.name).write_bytes(data)
PY
  # Host-mounted checkouts can report different inode and timestamp metadata inside Docker.
  git -C "$checkout" -c core.checkStat=minimal -c core.trustctime=false \
    am --whitespace=nowarn --keep-non-patch "$workspace"/vanadium-patches/*.patch
  git -C "$checkout" rev-parse HEAD > "$workspace/vanadium-applied"
fi
test "$(git -C "$checkout" rev-parse HEAD)" = "$(cat "$workspace/vanadium-applied")"

if [[ ! -s "$workspace/titanium-prepared" ]]; then
  python3 - "$titanium" "$workspace" <<'PY'
from pathlib import Path
from pprint import pformat
import sys

upstream, workspace = map(Path, sys.argv[1:])
config = {}
exec(compile((upstream / ".gclient").read_text(), ".gclient", "exec"), {"__builtins__": {}}, config)
config["solutions"][0]["custom_vars"]["checkout_pgo_profiles"] = False
hooks = [hook for hook in config["hooks"] if hook["name"] != "fetch_titanium_extension"]
assert len(hooks) == len(config["hooks"]) - 1
for hook in hooks:
    hook["action"] = [
        str(upstream / "vanadium" / arg.removeprefix("../vanadium/"))
        if arg.startswith("../vanadium/") else arg
        for arg in hook["action"]
    ]
config["hooks"] = hooks
(workspace / "chromium/.gclient").write_text(
    "".join(f"{key} = {pformat(value)}\n" for key, value in config.items())
)

script = (upstream / "patch.sh").read_text().splitlines(keepends=True)
# Ezzzk uses Chromium's component loader. Keep the standard safeguards for user-installed extensions.
omit = (
    "extensions/dist", "stage_bundled_extensions.inc", "extension_assets",
    "StageBundledExtensions", "chrome/common/chrome_paths.cc", "extension_safety_check_utils",
    "OffStoreInstallAllowedByPrefs", "g_allow_mv2_for_testing", "MV2DeprecationStatus",
    "FILTER_TOUCH_FOR_SECURITY", "ValidateExtensionLocales", "isLocalNetworkAccessPermissionRequired",
    "res/icon.sh",
)
(workspace / "titanium-ezzzk.patch.sh").write_text(
    "".join(line for line in script if not any(value in line for value in omit))
)
PY
  (
    cd "$checkout"
    gclient sync -D --no-history --nohooks
    gclient runhooks
    SCRIPT_DIR="$titanium"
    VERSION="$version"
    source <(sed -n '/^version_lt()/,$p' "$titanium/common.sh")
    source "$workspace/titanium-ezzzk.patch.sh"
  )
  printf '%s\n' "$titanium_revision" > "$workspace/titanium-prepared"
fi

# Password checkup referrers use a different enum from password settings referrers.
python3 - "$checkout" <<'PY'
from pathlib import Path
import sys

source = Path(sys.argv[1]) / "chrome/browser/password_manager/android/java/src/org/chromium/chrome/browser/password_manager/PasswordManagerHelper.java"
text = source.read_text()
old = """void launchPasswordCheckup(
            @PasswordCheckReferrer int referrer,"""
assert text.count(old) == 1
start = text.index(old)
call = """PasswordsPreferenceHelper.navigateToLocalPasswordManagerBackendSetting(
                    context, referrer);"""
replacement = """PasswordsPreferenceHelper.navigateToLocalPasswordManagerBackendSetting(
                    context, ManagePasswordsReferrer.CHROME_SETTINGS);"""
if call in text[start:]:
    text = text[:start] + text[start:].replace(call, replacement, 1)
else:
    assert replacement in text[start:]
if text != source.read_text():
    source.write_text(text)
PY

# Register Titanium's preference keys in assertion-enabled Chromium builds.
python3 - "$checkout" <<'PY'
from pathlib import Path
import sys

root = Path(sys.argv[1])
utils = root / "titanium/chromium_src/base/android/java/src/org/chromium/base/shared_preferences/SharedPrefsUtils.java"
registries = root / "chrome/browser/preferences/android/java/src/org/chromium/chrome/browser/preferences/AllPreferenceKeyRegistries.java"
text = utils.read_text()
old = """    static SharedPreferencesManager getSharedPrefManager() {
        return SharedPreferencesManager.getInstanceForRegistry(null);
    }"""
new = """    public static final PreferenceKeyRegistry REGISTRY =
            org.chromium.build.BuildConfig.ENABLE_ASSERTS
                    ? new PreferenceKeyRegistry(
                            "Titanium",
                            java.util.List.of(),
                            java.util.List.of("close_tabs_on_exit", "open_links_in_incognito"),
                            java.util.List.of())
                    : null;

    static SharedPreferencesManager getSharedPrefManager() {
        return SharedPreferencesManager.getInstanceForRegistry(REGISTRY);
    }"""
if old in text:
    text = text.replace(old, new, 1)
else:
    assert new in text or new.replace(
            "public static final PreferenceKeyRegistry",
            "public static final @Nullable PreferenceKeyRegistry") in text
if "import org.chromium.build.annotations.NullMarked;" not in text:
    text = text.replace(
            "import org.chromium.build.annotations.CheckDiscard;",
            "import org.chromium.build.annotations.CheckDiscard;\n"
            "import org.chromium.build.annotations.NullMarked;\n"
            "import org.chromium.build.annotations.Nullable;")
if "@NullMarked\npublic final class SharedPrefsUtils" not in text:
    text = text.replace("public final class SharedPrefsUtils", "@NullMarked\npublic final class SharedPrefsUtils")
text = text.replace(
        "public static final PreferenceKeyRegistry REGISTRY =",
        "public static final @Nullable PreferenceKeyRegistry REGISTRY =")
utils.write_text(text)
text = registries.read_text()
old = "assertNonNull(CachedFlagsSharedPreferences.REGISTRY))"
new = "assertNonNull(CachedFlagsSharedPreferences.REGISTRY),\n                            assertNonNull(org.chromium.base.shared_preferences.SharedPrefsUtils.REGISTRY))"
if old in text:
    registries.write_text(text.replace(old, new, 1))
else:
    assert new in text
PY

node "$project/scripts/android/prepare.mjs" "$checkout"
mkdir -p "$checkout/out/Ezzzk"
sed \
  -e 's/^chrome_public_manifest_package = .*/chrome_public_manifest_package = "io.github.arcjung.ezzzk.preview"/' \
  -e 's/^target_cpu = .*/target_cpu = "arm64"/' \
  -e 's/^is_official_build = .*/is_official_build = false/' \
  -e 's/^symbol_level = .*/symbol_level = 0/' \
  -e 's/^generate_linker_map = .*/generate_linker_map = false/' \
  "$titanium/args.gn" > "$checkout/out/Ezzzk/args.gn.pending"
printf '\nuse_remoteexec = false\nchrome_pgo_phase = 0\ntreat_warnings_as_errors = false\n' >> "$checkout/out/Ezzzk/args.gn.pending"
if cmp -s "$checkout/out/Ezzzk/args.gn.pending" "$checkout/out/Ezzzk/args.gn"; then
  rm "$checkout/out/Ezzzk/args.gn.pending"
else
  mv "$checkout/out/Ezzzk/args.gn.pending" "$checkout/out/Ezzzk/args.gn"
fi
(
  cd "$checkout"
  gn gen out/Ezzzk
  autoninja -C out/Ezzzk -j "${EZZZK_ANDROID_JOBS:-4}" chrome_public_apk
)
printf '%s\n' "$checkout/out/Ezzzk/apks/ChromePublic.apk"
