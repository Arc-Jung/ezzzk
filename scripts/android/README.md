# 이지직 Android APK

Chromium Android의 독립 앱 `io.github.arcjung.ezzzk.preview`에 이지직 MV3 확장을 내장한다. 새 일반 탭으로 처음 시작하면 치지직을 열고, 페이지에 로그인 버튼이 표시될 때 치지직의 로그인 흐름을 시작한다. 기존 탭을 복원하는 재실행에서는 Chromium 세션을 사용한다. 앱의 기본·원형 런처 아이콘은 이지직 로고를 사용한다.

이 설정은 내부 재생 시험용이다. H.264·AAC 호환성 확인을 위해 Chromium의 미디어 코덱 옵션을 사용한다. 공개 APK를 만들기 전에 포함된 코덱과 재배포 조건을 확인한다.

## Titanium 기반 빌드

현재 빌드 상태와 맥 재개 방법은 [작업 인계 문서](HANDOFF.md)에 있다.

Titanium `v159.0.8154.112`의 공개 소스를 기준으로 ARM64 APK 한 개를 빌드한다. 이지직 확장은 브라우저의 내장 확장으로 설치된다. [Titanium 소스와 빌드 문서](https://github.com/jqssun/android-titanium-browser/tree/v159.0.8154.112)

x86-64 Linux에서 Chromium Android 빌드 의존성과 `depot_tools`를 준비한다. 다음 명령은 그 도구들이 `PATH`에 있는 환경에서 실행한다. 마지막 인수는 Titanium 전용 작업 폴더다. [Chromium 빌드 환경 설정](https://chromium.googlesource.com/chromium/src/+/159.0.8154.112/docs/android_build_instructions.md)

```sh
yarn install --frozen-lockfile
yarn build
yarn playwright install chromium
bash scripts/android/build-titanium.sh /path/to/ezzzk-titanium-build
```

APK는 작업 폴더 아래 `chromium/src/out/Ezzzk/apks/ChromePublic.apk`에 생성된다. 메모리가 부족한 환경에서는 `EZZZK_ANDROID_JOBS=2`로 컴파일 작업 수를 줄일 수 있다. 같은 작업 폴더에서 명령을 다시 실행하면 기존 빌드 결과를 재사용한다.

### Windows에서 빌드

x86-64 Windows에서는 WSL 2 Ubuntu를 사용한다. `uname -m`으로 `x86_64`를 확인하고, 저장소와 빌드 폴더를 WSL의 Linux 파일시스템에 둔다. Node.js 24.22.2 이상인 24.x, Yarn 1.22.22, `depot_tools`와 Chromium Android 빌드 의존성을 준비한다. [Microsoft WSL 파일시스템 안내](https://learn.microsoft.com/en-us/windows/wsl/filesystems), [Chromium Android 빌드 환경](https://chromium.googlesource.com/chromium/src/+/159.0.8154.112/docs/android_build_instructions.md)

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

메모리 부족으로 종료되면 `EZZZK_ANDROID_JOBS=2 GOMEMLIMIT=2800MiB`로 낮추고 같은 작업 폴더에서 재개한다. 패치 적용 중 실패하면 Chromium 체크아웃에서 `git am --show-current-patch=diff`로 확인한다. Windows에서 ARM64 AVD를 실행하기 어려우면 완성 APK를 두 ARM64 AVD가 준비된 맥으로 복사해 테스트한다. [Android Emulator 가속 안내](https://developer.android.com/studio/run/emulator-acceleration)

## Chromium 기준 빌드

1. x86-64 Linux에 Chromium 소스와 Android 빌드 의존성을 준비하고 `159.0.8154.112` 태그를 체크아웃한다. 비어 있는 별도 체크아웃을 쓴다. [Chromium Android 빌드 문서](https://chromium.googlesource.com/chromium/src/+/159.0.8154.112/docs/android_build_instructions.md)
2. 이지직 저장소에서 `yarn install --frozen-lockfile`, `yarn build`, `yarn playwright install chromium`을 실행한다. `node scripts/android/prepare.mjs /path/to/chromium/src`로 확장 리소스와 앱 아이콘을 Chromium 체크아웃에 넣는다.
3. Chromium 소스의 `out/Ezzzk`를 만들고 [args.gn](args.gn)을 `out/Ezzzk/args.gn`으로 복사한다. `gn gen out/Ezzzk` 및 `autoninja -C out/Ezzzk chrome_public_apk`를 실행한다. 시험 파일은 `out/Ezzzk/apks/ChromePublic.apk`이다.

## 기기별 설치 및 30분 계측

ADB에 Pixel Fold와 Pixel 9 Pro XL을 연결한다. 에뮬레이션은 Android Studio의 해당 하드웨어 프로필로 진행한다. 기기마다 테스트 APK를 설치하고 이지직 설정 버튼과 채팅 오버레이가 나타나며 라이브 영상이 움직이는 시점부터 30분을 잰다. 공개 시청 가능한 방송 URL을 지정한다.

```sh
node scripts/android/verify-apk.mjs /path/to/ChromePublic.apk <adb-serial> <chzzk-live-url>
```

URL 자리에 `auto`를 쓰면 공개 치지직 홈페이지에서 방송 후보를 찾는다. `etc/tmp/android-apk/` 보고서에 설치 여부와 10초 간격의 영상 시계, 드롭 프레임, 오버레이 표시 상태가 저장된다. 30분 재생 검증을 통과하면 앱 화면을 같은 폴더에 PNG로 저장한다. 새 설치의 로그인 화면, 로그인 이후 앱 재실행, 런처에서 보이는 아이콘과 폴드 접기·펼치기는 별도로 확인한다. 로그인과 채팅 전송은 계정 소유자가 수행한다.
