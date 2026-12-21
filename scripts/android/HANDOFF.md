# 이지직 Titanium APK 작업 인계

`feat/android-chromium-apk` 브랜치에서 Titanium `v159.0.8154.112` 기반의 ARM64 APK를 준비했다. 이지직 0.1.102를 내장하고, 런처에 이지직 이름과 아이콘을 사용한다. 첫 일반 탭에서는 치지직을 열고 로그인 버튼이 보이면 공식 로그인 흐름을 시작하도록 구현했다. 시험 패키지명은 `io.github.arcjung.ezzzk.preview`다.

## 진행 상태

| 단계 | 상태 |
| --- | --- |
| 소스 준비 | 고정된 Titanium·Chromium 버전과 Vanadium 패치 299개 적용 확인 |
| 빌드 구성 | GN 생성과 APK 컴파일 시작 확인, 내장 확장 리소스 24개 생성 확인 |
| APK 생성 및 서명 검증 | 미완료 |
| Pixel Fold 및 Pixel 9 Pro XL 30분 재생 | 시작 전 |
| 실제 재생 스크린샷 및 PR | 두 기기 테스트 통과 후 진행 |

맥의 x86-64 Docker에서 컴파일 중 Rust 의존 파일 하나에 64KiB의 0 바이트가 들어간 것을 발견했다. 고정 커밋에 들어 있는 원본 파일로 복원한 뒤 실패했던 컴파일 명령이 통과하는 것을 확인했다. Docker의 메모리를 8GiB에서 16GiB로 늘리고 동시 컴파일 4개로 재개하는 것도 확인했다.

맥 빌드의 소스·의존성은 `/Volumes/EzzzkChromiumBuild/TitaniumEzzzk`에, 중간 출력은 Docker 볼륨 `ezzzk-titanium-out-linux`에 있다. 빌드 로그는 맥 저장소의 `etc/tmp/android-apk/titanium-build.log`에 있다. 이 파일들은 로컬에 보존돼 있다. Windows에서 이 브랜치를 체크아웃하면 소스와 빌드 스크립트로 새 빌드를 시작한다.

## Windows에서 빌드

Windows PC가 x86-64라면 WSL 2의 Ubuntu x86-64에서 실행한다. WSL 안의 `uname -m`이 `x86_64`인지 확인한다. 저장소와 빌드 폴더는 WSL의 Linux 파일시스템에 둔다. RAM이 16GiB 이상인 빌드 환경에서는 동시 작업 4개부터 시작한다. 공간은 Chromium 문서의 최소 요구량보다 여유 있게 확보한다. [Microsoft WSL 파일시스템 안내](https://learn.microsoft.com/en-us/windows/wsl/filesystems), [Chromium Android 빌드 환경](https://chromium.googlesource.com/chromium/src/+/159.0.8154.112/docs/android_build_instructions.md)

Chromium 문서에 따라 `depot_tools`와 Linux·Android 빌드 의존성을 준비하고, Node.js 24.22.2 이상인 24.x와 Yarn 1.22.22를 설치한다. 아래 명령은 WSL 셸에서 실행한다.

```bash
mkdir -p ~/dev
cd ~/dev
git clone --branch feat/android-chromium-apk https://github.com/Arc-Jung/ezzzk.git
cd ezzzk
yarn install --frozen-lockfile
yarn build
yarn playwright install --with-deps chromium

set -o pipefail
EZZZK_ANDROID_JOBS=4 GOMEMLIMIT=4800MiB \
  bash scripts/android/build-titanium.sh "$HOME/dev/ezzzk-titanium-build" \
  2>&1 | tee "$HOME/dev/ezzzk-titanium-build.log"
```

빌드 중 메모리 부족으로 종료되면 `EZZZK_ANDROID_JOBS=2 GOMEMLIMIT=2800MiB`로 낮춰 같은 작업 폴더에서 다시 실행한다. 다른 컴파일 오류가 나면 로그의 첫 실제 실패와 `chromium/src/out/Ezzzk/siso_output`을 확인한다. 패치 적용 중 오류가 났다면 작업 폴더를 지우기 전에 Chromium 체크아웃에서 `git am --show-current-patch=diff`로 실패한 패치를 확인한다.

## APK와 재생 테스트 검증

빌드 결과는 `~/dev/ezzzk-titanium-build/chromium/src/out/Ezzzk/apks/ChromePublic.apk`에 생성된다. Android SDK의 `apksigner verify --verbose`로 서명을 검증하고 `aapt dump badging`으로 패키지명과 `arm64-v8a`를 확인한다.

Pixel Fold와 Pixel 9 Pro XL의 **ARM64 에뮬레이터**를 준비한다. Windows x86-64에서 ARM64 AVD의 하드웨어 가속을 사용할 수 없다면, 완성 APK를 ARM64 AVD 두 대가 준비된 맥으로 복사해 재생 테스트를 진행한다. [Android Emulator 가속 안내](https://developer.android.com/studio/run/emulator-acceleration)

테스트 호스트에서 `ANDROID_HOME`을 Android SDK 경로로 지정하고 `adb`를 `PATH`에 둔다. [빌드 및 테스트 스크립트 안내](README.md)

```bash
adb devices -l
node scripts/android/verify-apk.mjs /path/to/ChromePublic.apk <fold-adb-serial> auto 1800
node scripts/android/verify-apk.mjs /path/to/ChromePublic.apk <xl-adb-serial> auto 1800
```

위 테스트는 서로 다른 터미널에서 동시에 실행할 수 있다. 두 JSON 보고서에서 `passed: true`와 30분 연속 재생을 확인하고, 생성된 PNG 두 장에서 영상과 채팅 오버레이가 실제로 표시되는지 확인한다. 마지막으로 스크린샷을 브랜치에 추가하고 PR을 생성한다.
