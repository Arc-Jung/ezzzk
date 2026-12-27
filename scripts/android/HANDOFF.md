# 이지직 Titanium APK 작업 인계

**목표** · 이지직 0.1.102와 런처 아이콘을 내장한 Titanium `v159.0.8154.112` ARM64 APK 한 개를 만든다. 첫 실행에 치지직을 열고 공식 로그인 흐름을 시작한다. 시험 패키지는 `io.github.arcjung.ezzzk.preview`, 작업 브랜치는 `feat/android-chromium-apk`다.

## 현재 상태

- **2026-12-27 23:02 KST** · 맥에서 기존 빌드를 재개했다. Docker 메모리 16GiB 설정과 동시 컴파일 4개로, 이번 실행에서 **3,106/54,541개 완료, 51,435개 남음**을 확인했다. 이 수치는 시점 기록이다. 최신 수치는 빌드 로그의 마지막 `F` 줄에서 확인한다.
- Vanadium 패치 299개 적용, GN 생성, 내장 확장 리소스 24개 생성, 확장 단위 테스트 1,464개 통과를 확인했다. **APK 생성·서명, Pixel 재생 테스트, 스크린샷, PR은 남아 있다.**
- 앞선 Rust 컴파일 오류는 소스 파일의 64KiB 영역이 0으로 채워져 발생했다. 고정 커밋의 원본 파일을 복원하고 실패한 명령을 재실행해 통과했다. 비슷한 오류가 나면 현재 파일과 Git 원본을 비교한 뒤 손상된 파일만 복원한다.

## 맥에서 점검·재개

저장소는 `/Users/air/dev/ezzzk`, 빌드 소스와 의존성은 `/Volumes/EzzzkChromiumBuild/TitaniumEzzzk`, 컴파일 출력은 Docker 볼륨 `ezzzk-titanium-out-linux`에 있다. 아래 명령은 맥 저장소에서 실행한다.

```bash
job="gui/$(id -u)/io.github.arcjung.ezzzk.titanium-build"
launchctl print "$job"
docker top ezzzk-titanium-build -eo pid,etime,comm
tail -n 30 etc/tmp/android-apk/titanium-qa-launchd.log
tail -n 80 etc/tmp/android-apk/titanium-build.log
```

작업이 실행 중이면 그대로 진행한다. 실패했다면 `titanium-build.log`의 첫 오류와 컨테이너 내 `/work/TitaniumEzzzk/chromium/src/out/Ezzzk/siso_output`을 확인한다. 원인을 해결한 뒤 컨테이너가 멈춰 있으면 `docker start ezzzk-titanium-build`로 시작하고, 작업이 종료된 상태에서 `launchctl kickstart "$job"`으로 재개한다. 같은 출력 볼륨을 사용한다.

Windows로 옮길 경우 브랜치를 x86-64 WSL 2의 Linux 파일시스템에 체크아웃하고 [빌드 절차](README.md#windows에서-빌드)를 따른다. 맥 중간 출력은 로컬에 있어 Windows에서는 새로 빌드한다.

## 완료 조건

1. 빌드 작업이 `etc/tmp/android-apk/ezzzk-titanium-preview-arm64.apk`를 생성하면 `apksigner verify --verbose`와 `aapt dump badging`으로 서명, 패키지명, `arm64-v8a`를 확인한다.
2. 번들 작업이 Pixel Fold(`emulator-5570`)와 Pixel 9 Pro XL(`emulator-5572`) ARM64 에뮬레이터에서 각각 1,800초 재생 테스트를 동시에 실행한다. `etc/tmp/android-apk/`의 두 JSON에서 `passed: true`를 확인하고, 같은 경로의 PNG에서 영상과 채팅 오버레이가 표시되는지 확인한다.
3. 두 기기가 모두 통과하면 실제 스크린샷 두 장을 브랜치에 추가하고 PR을 한 건 생성한다. 단계 전환이나 실패·복구가 있을 때 이 문서의 **현재 상태**를 최신 시각과 검증 결과로 갱신한다.
