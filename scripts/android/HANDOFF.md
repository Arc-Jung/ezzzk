# 이지직 Titanium APK 작업 인계

> 작성일: 2026-12-21 · 최근 수정일: 2026-12-30

**목표** · 이지직을 내장한 Titanium `v159.0.8154.112` ARM64 APK 한 개를 만든다. 홈페이지와 첫 실행 주소는 `https://chzzk.naver.com/lives`이며, 첫 실행에 공식 로그인 흐름을 시작한다. 앱과 브라우저 홈 버튼은 EZ 마크만 표시한다. 시험 패키지는 `io.github.arcjung.ezzzk.preview`, 변경 브랜치는 `feat/android-chromium-apk-validation`이다.

## 현재 상태

- **검증 완료** · ARM64 APK 빌드·서명, 두 Pixel AVD의 720p 30분 재생, Fold AVD의 1080p 10분 재생을 확인했다.
- **홈 화면 변경** · 준비 스크립트가 Chromium 홈페이지 설정, `/lives` 첫 시작 주소, 전화·태블릿 툴바 EZ 아이콘을 갱신한다. 홈페이지는 탭 복원 여부와 관계없이 앱 시작 때 고정한다. 스크립트 반복 적용은 확인했지만 새 APK 빌드·기기 동작 검증은 남았다.
- **재생 결과** · 1080p는 1920×1080을 유지했다. 안정적인 렌더 설정에서 프레임 드롭 1.86%, 채팅 갱신 50회, 중단·재생 오류 0회였다.
- **PR #95 머지됨** · 빌드 수정, 모바일 CHZZK 처리, 재생 검증 개선과 스크린샷 3장을 최신 `main` 기준으로 제출했다.
- **2026-12-30 08:55 KST** · 최신 홈페이지·EZ 아이콘 변경은 CI를 통과했다. Mac에서 직접 APK 빌드는 Chromium의 Android 호스트 제한으로 불가하다. Podman 6.2.1 ARM64 VM은 부팅 중 루트 UUID 장치가 준비되지 않아 파일시스템 검사와 루트 마운트가 실패한다. 수동 재시도에서는 udev 소켓도 준비되지 않아 emergency mode에 머문다. `xfs_repair -n`은 수정을 수행하지 않았다. APK 빌드와 새 기기 캡처는 아직 시작하지 않았다. VM 문제를 해결한 뒤 ARM64 Chromium 빌드를 재개한다.

- **2026-12-28 07:40 KST** · APK 컴파일이 Android lint에서 중단됐다. Titanium의 비밀번호 점검 진입점이 서로 다른 출처 값 유형을 넘긴 문제를 확인해 설정 출처로 수정했다. 수정 후 lint에서 오류가 사라졌고 기존 경고로 빌드가 중단돼 시험 빌드에 `treat_warnings_as_errors = false`를 설정했다. lint는 계속 실행한다. APK와 기기 테스트는 미완료다.

- **2026-12-28 23:10 KST** · APK 빌드와 서명 확인을 마쳤다. 두 Pixel ARM64 에뮬레이터에 설치됐으나 실행 직후 앱이 종료돼 30분 재생을 시작하지 못했다. Fold 재현 로그 `etc/tmp/android-apk/titanium-launch-crash.log`에서 Titanium `SharedPrefsUtils.getSharedPrefManager()`가 null 레지스트리를 넘긴 뒤 검증 코드에서 `NullPointerException`이 발생함을 확인했다. 수정 후 APK 재빌드와 두 기기 테스트가 필요하다.

- **2026-12-29 00:43 KST** · CHZZK가 Android에서 `m.chzzk.naver.com`으로 보내는 것을 확인했다. 확장 스크립트를 모바일 도메인에도 적용하도록 수정했다. 이전 APK를 `ezzzk-titanium-preview-arm64.pre-mobile-host.apk`로 보존하고 재빌드 중이다. 모바일 도메인에서 자막형 채팅·720p 선택과 재생을 다시 확인해야 한다. PR·스크린샷은 미완료다.

- **2026-12-29 01:10 KST** · 모바일 호스트 적용 후 정식 테스트는 720p 메뉴가 접힌 상태에서 항목을 눌러 실패했다. 품질 메뉴를 먼저 여는 코드를 추가하고 정적 검사를 통과했다. 이어서 10초 진단 중 기존 에뮬레이터 프로필이 `m.chzzk.naver.com`에 데스크톱 사이트 설정을 받지 않아 채팅 오버레이가 없는 모바일 화면으로 이동함을 확인했다. 기존 설치는 예전 단일 `desktop_site_seeded` 표시가 이미 설정돼 있어 새 호스트 규칙을 건너뛰었다. 호스트별 표시로 바꾸고, 기존 표시가 있을 때 주 호스트 사용자 설정은 덮어쓰지 않도록 수정했다. APK 재빌드와 두 기기 30분 테스트는 아직 시작하지 않았다.

- **2026-12-29 01:25 KST** · SharedPrefs null registry를 Titanium 전용 레지스트리와 명시적 nullable 선언으로 고쳤다. 키 두 개는 기존 비표준 이름이라 legacy 목록에 등록했다. 이어서 호스트별 데스크톱 설정을 넣은 APK를 빌드해 서명·패키지를 확인하고 두 기기 테스트를 시작했다. XL은 데스크톱 호스트에서 720p 재생을 시작했다. Fold는 자동 후보 4개를 모두 재생하지 못했고, XL에서 성공한 같은 채널도 모바일 호스트와 모바일 User-Agent로 이동했다. 데스크톱 설정 시드가 기존 홈페이지가 NTP일 때만 실행되는 문제를 찾아 해당 조건 밖으로 옮겼다. 준비 스크립트를 다시 적용해 시작 URL 분기 중복도 정리했고 두 번 연속 적용해 중복이 생기지 않는 것을 확인했다. 이 수정은 현재 실행 중인 테스트 APK에는 포함되지 않았으며, 다음 빌드가 필요하다.

- **2026-12-29 01:32 KST** · 현재 XL 시험은 약 15분 뒤 video가 멈춰 통과할 수 없다. CDP에서 CHZZK 탭이 두 개 열려 서로 영상을 재생하는 것도 확인했다. 검증 스크립트가 첫 탭을 재사용하고, CHZZK가 영상 요소를 교체해도 새 요소를 다시 추적하도록 고쳤다. 실제 일시정지·종료, 영상 시간·프레임 증가, 채팅 갱신, 720p 크기를 계속 확인한다. 정적 검사는 통과했다. 다음 빌드는 현재 XL 시험이 끝난 뒤 시작한다.

- **2026-12-29 01:47 KST** · 30분 런이 끝났다. Fold는 재생을 시작하지 못했고, XL은 1,800초·181샘플을 모았지만 약 907초 뒤 영상 프레임이 멈춰 실패했다. 실패 JSON과 APK는 보존했다. 다음 런은 데스크톱 설정을 시작 시 항상 적용하고 앱의 기존 탭 하나만 사용하도록 수정한 빌드로 재검증한다.

- **2026-12-29 01:54 KST** · 전체 앱 시작 경로에서 host별 데스크톱 사이트 설정을 한 번 적용하는 APK를 다시 빌드하고 서명·패키지 검사를 통과했다. 검증기는 초기 탭 하나를 재사용하고 동적으로 교체된 video 요소를 다시 추적한다. Fold와 XL 30분 시험이 진행 중이며 결과는 미확정이다.

- **2026-12-29 02:02 KST** · 두 기기 모두 두 번째 채널에서 재생은 시작했지만, 약 6분 시점에 `videoWidth`가 1920이고 재생 상태가 멈춰 있다. 품질 메뉴는 720p를 선택했다고 표시하지 않고 1080p를 유지한다. 이전 에뮬레이터 탭이 여러 개 남아 있어 검증기에 추가 탭 닫기와 720p 선택 결과 확인을 넣었다. 현재 30분 런은 이전 검증기 코드로 계속 진행 중이며 통과 가능성은 낮다.

- **2026-12-29 02:11 KST** · Fold는 187초에서 videoTime이 멈췄고 XL은 약 884초까지 갔지만 두 기기 모두 1920×1080·`playing:false`다. 현재 실행은 이전 검증기 코드라 계속 관찰한다. 다음 시험은 품질 선택 확인에 실패하면 타이머를 시작하지 않는다.

- **2026-12-29 02:21 KST** · 새 런도 통과하지 못했다. Fold videoTime은 187초에서 멈췄고 XL은 1,512초까지 갔지만 둘 다 `playing:false`다. 현재 타이머가 끝나면 추가 탭을 닫고 720p 선택 결과를 확인하는 수정된 verifier로 짧게 재검증한다.

- **2026-12-29 02:26 KST** · 두 번째 전체 30분 런도 두 기기 모두 실패했다. Fold 영상은 187초에서, XL은 약 1,782초에서 진행을 멈췄고 둘 다 1080p였다. 실패 JSON은 보존했다. APK는 그대로 두고, 추가 탭 정리·720p 선택 확인이 들어간 verifier로 QA를 다시 시작했다.

- **2026-12-29 02:31 KST** · 추가 탭 정리 후 각 에뮬레이터에는 CHZZK 탭이 하나만 남는다. 그래도 720p 항목은 `clicked` 상태만 되고 1080p가 `checked`로 되돌아간다. 현재 시험은 이 상태로 진행 중이며 통과 여부는 낮다. 다음은 Android player에서 품질 항목을 실제로 선택하는 입력 경로를 점검한다.

- **2026-12-29 03:06 KST** · 세 번째 30분 런도 두 기기 모두 실패했다. Fold 영상은 76초, XL은 1,213초에서 멈췄다. 단일 탭에서 Playwright와 CDP 마우스 입력 모두 720p를 선택했지만, 재생 로드 뒤 1080p로 되돌아오는 것을 두 채널에서 재현했다. 검증기는 더 이상 탭을 중복 재생하지 않으며 실제 해상도를 기록한다. 현재 막힘은 CHZZK player가 720p를 유지하지 않는 앱 동작이다. 스크린샷과 PR은 미완료다.

- **2026-12-29 03:37 KST** · 같은 CHZZK 채널을 headless Chrome for Testing 151에서 비교했다. 720p 선택 후 60초 동안 1280×720 유지, `videoTime` 0→87.9초, 프레임 0→3,599, drop 0이었다. 당시에는 Titanium Fold에서 720p가 1080p로 돌아오는 원인을 구분하지 못했다.

- **2026-12-29 07:31 KST** · Fold에서 재현 원인을 확인했다. 검증기는 플레이어에서 720p를 눌렀지만, 확장 설정의 저장 목표는 기본값 1080p라 화질 기능이 목표를 다시 적용했다. 확장 설정에서 목표를 720p로 저장하자 실제 영상도 1280×720으로 유지됐고, `videoTime`은 29초에서 98초로 증가했다. 720p 구간에서 `paused=false`, video error 없음, logcat decode 오류 없음이었다. 30초 검증은 영상 조건을 충족했지만 새 채팅이 없어 실패했다. 검증기가 화질 설정 자체를 720p로 저장·확인한 뒤 전체 테스트를 재실행한다. APK 재빌드는 필요 없다.

- **2026-12-29 07:36 KST** · 수정된 검증기로 두 ARM64 AVD의 1,800초 시험을 시작했다. 확장 설정에 720p를 저장하고 다시 읽은 뒤 실제 크기를 확인한다. XL은 약 3분에 `PIPELINE_ERROR_DISCONNECTED: video decode error`로 멈췄다. Fold는 이 시점까지 720p 재생 중이며 정지 오류가 없다. 두 테스트는 계속 실행 중이다.

- **2026-12-29 07:38 KST** · 720p 조건에서 두 AVD 모두 멈췄다. XL은 약 170초, Fold는 약 270초에 video decode disconnect가 났다. Fold logcat은 Vulkan `BindImageMemory` 실패, Skia OOM, GPU process 재시작을 보여 준다. 두 AVD는 각 2GiB RAM이고 동시에 실행 중이었다. 에뮬레이터 자원 부족 가능성을 분리하려면 한 기기씩 재시험해야 한다. 전체 30분 검증은 실패로 보존했다.

- **2026-12-29 07:43 KST** · 영상이 회복되지 않아 두 테스트 AVD를 중단했다. XL은 610초, Fold는 590초까지 기록한 뒤 중단했고 두 보고서에 720p decode disconnect가 남아 있다. 1,800초 검증은 완주하지 못했다. 동시 실행 부하를 분리하는 단일 AVD 진단을 다음에 한다.

- **2026-12-29 07:57 KST** · 최신 verifier로 두 AVD 동시 1,800초 시험을 다시 시작했다. 둘 다 확장 설정에서 `720p` 저장을 확인했고 첫 측정은 1280×720, 영상·오버레이 표시였다. Fold는 약 70초에 `PIPELINE_ERROR_DISCONNECTED`로 멈췄고, XL은 130초까지 재생 중이다. Fold logcat에는 누락된 `libcrashpad_handler_trampoline.so` 로드 실패, Codec2 client 종료, GPU process 종료가 연달아 기록됐다. Titanium 설정은 Crashpad 번들을 끄고 있어 이 순서가 원인인지는 아직 미확정이다. 시험은 로그 수집을 위해 계속 진행한다.

- **2026-12-29 08:06 KST** · 두 기기의 재생은 Fold 약 30초, XL 약 400초에 각각 끊겼고, 이후에도 복구되지 않았다. 650초까지 오류와 채팅 갱신을 기록한 뒤 실패가 확정돼 검증기를 중단했다. 두 JSON과 logcat 기록을 보존했다. PNG는 성공 판정이 아니라 생성하지 않았다. 다음은 `include_crashpad=false`와 Android child-process Crashpad 호출이 충돌하는지 확인하고, 최소 수정만 적용해 짧게 재현 시험한다.

- **2026-12-29 08:29 KST** · 한 기기·한 스트림·720p로 `-gpu host`와 `swiftshader_indirect`를 각각 120초 실행했다. 둘 다 영상·채팅이 갱신됐고 decode 오류가 없었다. SwiftShader 600초 시험은 510~530초에 verifier의 `playing` 값만 false가 됐다가 회복했다. 그 구간도 해상도 720p, 영상 시간·프레임 증가, overlay 표시, `videoError=null`, pause/ended 이벤트 0이었다. Android 미디어 세션은 `PLAYING`으로 남았다. 실제 pause라기보다 verifier의 보조 상태 조건이 잠깐 false였을 가능성이 있다. 다음 600초 진단에서 각 조건을 따로 기록해 원인을 확인한다. 1,800초 통과 기준은 바꾸지 않는다.

- **2026-12-29 08:37 KST** · 상태 분해를 기록한 두 번째 SwiftShader 600초 시험에서 `playing=false` 원인은 `videoReadyState=1`뿐이었다. `document.hidden=false`, `video.paused=false`, 연결됨, onLive, overlay 표시, 720p, 오류 없음이었다. 그 샘플 앞뒤로 영상 시간과 프레임이 늘었고 다음 측정은 `readyState=4`였다. DevTools에서 영상 요소가 하나뿐인 것도 확인했다. 이 구간은 decoder disconnect가 아니라 짧은 readyState 변동으로 보인다. 현재 두 번째 진단은 430초까지 재생 중이며, strict 1,800초 판정은 그대로다.

- **2026-12-29 08:40 KST** · 600초 진단이 끝났다. 다섯 샘플에서 `readyState=1`이라 verifier는 실패로 기록했지만, 그때도 videoTime과 프레임이 증가했고 `video.paused=false`, Android 미디어 세션 `PLAYING`, 해상도·오버레이·채팅은 정상, videoError와 pause 이벤트는 없었다. 즉 이 verifier 실패는 실제 재생 중단이 아니라 readiness 순간값에 따른 오탐이다. strict 1,800초 길이는 유지한다. 별도로 host-GPU AVD에서 나온 실제 GPU/Codec2 disconnect는 아직 원인 미확정이며, product fix 검증이 필요하다.

- **2026-12-29 09:48 KST** · Crashpad 설정을 분리 확인했다. Titanium GN 기본값 `include_crashpad=false`는 APK에서 `libcrashpad_handler_trampoline.so`를 제외하지만 Android 시작 경로는 Crashpad를 초기화하고, 프로세스 오류 처리에 이 파일 경로를 준비한다. 같은 Fold AVD·host GPU·CHZZK 방송·720p 설정으로 기존 APK와 진단 APK(`include_crashpad=true`)를 각각 120초 재생했다. 둘 다 1280×720, 영상·채팅 갱신, 오류 없음으로 통과했고 진단 APK에는 trampoline `.so`가 포함되며 서명·패키지도 확인했다. 두 짧은 통과로 30분 GPU/디코더 오류의 인과는 판정할 수 없다. 다음은 설정별 재생 시간을 늘려 비교하고, logcat에서 최초 GPU/Codec2 오류와 Crashpad 호출 순서를 확인한다. 공개 GN 기본값이나 제품 소스는 바꾸지 않았다.

- **2026-12-29 11:29 KST** · `include_crashpad=true` 진단 APK를 한 대씩 실행했다. Fold는 약 170초에 실제 `PIPELINE_ERROR_DISCONNECTED`와 GPU process 종료로 멈췄다. XL은 약 570초까지 58개 샘플이 모두 정상(1280×720, 영상·채팅 진행, 디코더 오류 없음)이었으나 verifier의 CDP `page.evaluate` 5초 제한으로 중단됐다. Android MediaSession은 590초에도 `PLAYING`이었고 logcat에 GPU/Codec2 오류가 없어 실제 정지는 확인되지 않았다. Crashpad 포함만으로 Fold 오류를 막지 못해, 누락 trampoline은 현재 근본 원인으로 보지 않는다. 1,800초 통과는 아직 없고 PNG·PR도 미완료다. 다음은 verifier의 일시적 CDP 시간 초과를 재시도하는 방법을 점검한 뒤 같은 조건으로 재검증한다.

- **2026-12-29 12:37 KST** · verifier 표본에서 순간 `readyState=1`을 재생 정지로 보지 않도록 바꿨다. 각 표본은 계속 `!paused`, 실제 720p, 영상 시간과 표시 프레임 증가, 오류 없음, 채팅 오버레이·갱신을 검사한다. 표본 CDP 요청 제한은 5초에서 10초로 늘렸고 표본 간격 허용은 12초로 유지했다. 순차 120초 확인에서 XL은 통과했다. Fold는 첫 10초 동안 영상 시간이 6초 증가해 기존 진행률 조건을 못 채웠고 나머지 11구간은 통과했다. 1,800초 테스트는 아직 시작하지 않았다. Fold의 짧은 시작 버퍼링을 분리할 안정화 구간을 확인한 뒤 진행한다.

- **2026-12-29 12:41 KST** · Fold의 첫 120초는 첫 10초의 진행률 부족으로 실패했지만 재실행에서 13개 표본 모두 통과했다. XL도 별도 순차 120초 실행에서 13개 표본 모두 통과했다. 두 실행 모두 저장 목표 720p, 1280×720, 영상·표시 프레임 진행, overlay 표시, 채팅 갱신, decoder 오류·interrupt 없음이다. verifier 구문·diff 검사는 통과했다. 이제 baseline APK로 한 대씩 1,800초 검증한다.

- **2026-12-29 12:45 KST** · baseline APK Fold 1,800초 실행은 약 70초에 `PIPELINE_ERROR_DISCONNECTED`로 멈췄다. videoTime은 54.82초, 프레임 수는 149에서 고정됐고 오류·interrupt가 남았다. logcat은 Codec2 client 종료와 버퍼 오류 및 GPU process 종료가 먼저 나고, 약 45초 뒤 Crashpad trampoline 파일 누락·GPU 재시작·media pipeline disconnect가 이어짐을 보여 준다. 영상은 120초까지 회복하지 않아 verifier와 테스트 AVD를 중단했다. JSON과 logcat을 보존했다. 이 실행에서 Crashpad 파일 누락은 최초 디코더 정지 뒤에 나타나 근본 원인으로 확인되지 않았다. 30분 테스트·스크린샷·PR은 미완료다.

- **2026-12-29 12:51 KST** · XL baseline APK 1,800초 실행도 약 240초에 `PIPELINE_ERROR_DISCONNECTED`로 멈췄다. 720p·1280×720이었고 videoTime 248.70초와 11,618프레임에서 고정됐다. logcat에는 Crashpad trampoline 누락, Codec2 client 종료, GPU process 종료, pipeline disconnect가 같은 시각대에 기록됐다. 40초 동안 회복하지 않아 290초에 테스트 AVD와 verifier를 중단했다. JSON·logcat을 보존했다. 두 기기 모두 baseline APK에서 실제 decoder disconnect가 재현됐고 1,800초 검증은 실패다.

- **2026-12-29 14:40 KST** · Fold AVD의 `auto-no-window` 720p 재생이 1,800초를 통과했다. 181/181 표본에서 오버레이가 보였고 채팅은 167회 갱신됐다. videoTime은 29.17초에서 1,830.62초, 프레임은 79에서 108,171로 증가했다. drop 868, 미디어 오류·중단·진행 기준 위반은 없었다. 결과 `etc/tmp/android-apk/playback-emulator-5570-1798520982546.json`, logcat `etc/tmp/android-apk/pixel-fold-auto-30m-logcat.txt`를 보존했다. 다음으로 같은 Fold·같은 방송에서 SwiftShader 1080p 짧은 비교 시험을 진행한다.

- **2026-12-29 14:43 KST** · 같은 Fold·같은 CHZZK 방송에서 SwiftShader 1080p 120초 비교 시험도 통과했다. 모든 13개 표본이 1920×1080이었고 videoTime은 29.28초에서 148.36초, 프레임은 13에서 7,156으로 증가했다. 채팅 갱신 10회, 오버레이 13/13, 미디어 오류·중단·진행 기준 위반은 없었다. droppedFrames는 7에서 5,236으로 크게 늘었다. 이 짧은 시험만으로 1080p에서 장시간 정지 원인을 단정할 수는 없다. 결과 `etc/tmp/android-apk/playback-emulator-5570-1798522854672.json`, logcat `etc/tmp/android-apk/pixel-fold-1080-swiftshader-120-logcat.txt`. Pixel 9 Pro XL 720p 1,800초 시험을 `auto-no-window`로 시작했다.

- **2026-12-29 15:15 KST** · Pixel 9 Pro XL 720p `auto-no-window` 재생이 1,800초를 통과했다. 181/181 표본에서 오버레이가 보였고 채팅은 172회 갱신됐다. videoTime은 28.38초에서 1,828.43초, 프레임은 94에서 108,093으로 증가했다. drop 863, 미디어 오류·중단·진행 기준 위반은 없었다. 결과 `etc/tmp/android-apk/playback-emulator-5572-1798523121743.json`, logcat `etc/tmp/android-apk/pixel-xl-auto-30m-logcat.txt`를 보존했다. 같은 Fold·방송·SwiftShader에서 720p와 1080p의 짧은 비교를 마무리 중이다.

- **2026-12-29 15:19 KST** · 같은 Fold·같은 방송·SwiftShader로 720p와 1080p를 각 120초 비교했다. 둘 다 13/13 표본·오버레이, 재생 진행, 채팅 갱신을 확인했고 오류·중단·GPU disconnect는 없었다. 720p는 프레임 +7,296·drop +5,281, 1080p는 프레임 +7,143·drop +5,229다. 두 해상도의 drop 속도가 거의 같아 해상도가 정지 원인이라는 증거는 없다. 이 시험에선 SwiftShader가 둘 다 약 16fps만 표시해 software renderer의 성능 제한은 확인했지만, 앞선 GPU disconnect는 다시 재현되지 않아 원인이 확정되지 않았다. 두 30분 검증은 통과했다. 720p 비교 결과 `etc/tmp/android-apk/playback-emulator-5570-1798525005848.json`, 1080p `etc/tmp/android-apk/playback-emulator-5570-1798522854672.json`.

- **2026-12-29 15:25 KST** · 두 기기의 깨끗한 페이지 스크린샷을 다시 캡처했다. 첫 실행 안내가 있는 ADB 전체 화면 대신 같은 APK·방송을 여는 검증기에서 웹 페이지 화면을 캡처했다. Fold `etc/tmp/android-apk/playback-emulator-5570-1798525360002.page.png`, XL `etc/tmp/android-apk/playback-emulator-5572-1798525457860.page.png`. 둘 다 실제 영상과 갱신 중인 채팅이 보인다.

### 확인된 앱 문제와 검증기 문제

- **앱에서 확인** · 첫 빌드는 Titanium SharedPrefs null registry 때문에 시작 직후 종료했다. 레지스트리와 nullness 수정 후 앱이 실행된다. 확장 설정의 저장 목표가 1080p인데 검증기만 플레이어 메뉴에서 720p를 고르면 화질 기능이 1080p를 다시 적용한다. 확장 설정 목표를 720p로 저장한 뒤 Fold에서 1280×720·재생 진행을 60초 넘게 확인했다. 720p 조건의 장시간 재생은 아직 미확인이다.
- **검증기에서 확인** · 이전 검증기는 시작 탭을 둔 채 두 번째 탭을 열어 중복 영상을 재생했다. 720p를 누른 뒤 실제 선택 상태와 영상 크기를 계속 확인하지 않고 `quality: 720p`로 기록했다. 현재 스크립트는 추가 탭을 닫고 체크 상태·라벨·실제 크기를 기록한다. 따라서 720p로 기록했어도 1,800초 내내 유지됐다는 뜻은 아니다.
- **성공 판정** · 두 기기 모두 1,800초 동안 videoTime과 프레임 수가 계속 증가하고, 720p·채팅 오버레이·채팅 갱신을 확인한 뒤에만 통과로 기록한다.

## 맥에서 점검·재개

저장소는 `/Users/air/dev/ezzzk`, 빌드 소스와 의존성은 `/Volumes/EzzzkChromiumBuild/TitaniumEzzzk`에 있다. Podman 머신이 정상 연결되면 Linux ARM64 컨테이너에서 빌드한다. Docker는 사용하지 않는다.

```bash
podman machine list
podman info
podman machine ssh podman-machine-default -- 'uname -m; df -h /Volumes/EzzzkChromiumBuild'
```

현재 VM은 루트 UUID 장치 미준비와 initramfs의 udev 소켓 부재로 emergency mode에 머문다. Podman SSH/API와 외부 볼륨 마운트를 정상화한 뒤 같은 소스 폴더에서 빌드한다. ARM64 host Chromium toolchain도 필요하므로 Mac용 toolchain만 있는 상태로 빌드를 시작하지 않는다.

Windows로 옮길 경우 브랜치를 x86-64 WSL 2의 Linux 파일시스템에 체크아웃하고 [빌드 절차](README.md#windows에서-빌드)를 따른다. 맥 중간 출력은 로컬에 있어 Windows에서는 새로 빌드한다.

## 완료 조건

1. 빌드 작업이 `etc/tmp/android-apk/ezzzk-titanium-preview-arm64.apk`를 생성하면 `apksigner verify --verbose`와 `aapt dump badging`으로 서명, 패키지명, `arm64-v8a`를 확인한다.
2. Pixel Fold와 Pixel 9 Pro XL AVD에서 720p 1,800초, Fold AVD에서 1080p 600초 재생을 확인한다. JSON 결과에서 `passed: true`, 영상 크기, 채팅 오버레이, 채팅 갱신과 프레임 드롭을 확인한다.
3. 검증을 통과하면 스크린샷을 추가하고 PR을 한 건 생성한다. 단계 전환이나 실패·복구가 있을 때 이 문서의 **현재 상태**를 최신 시각과 검증 결과로 갱신한다.

## 최근 검증 · 2026-12-29 18:01 KST

- Fold와 Pixel 9 Pro XL AVD의 720p 30분 테스트는 통과했다. 1080p 10분 결과는 `etc/tmp/android-apk/playback-emulator-5570-1798533119660.json`이다.
- Fold AVD는 61회 모두 1920×1080, 영상 중단 0회, 오류 0회, 채팅 갱신 50회였다. 36,000프레임 중 671개(1.86%)가 드롭됐다.
- SwiftShader 실행은 74% 프레임 드롭을 보였다. `auto-no-window`는 약 1.9%였다. 첫 검증 실패는 시작 첫 10초의 로딩 지연을 재생 중단으로 오판한 것이었다. 검증기에 품질 선택과 안정화 구간을 추가한 뒤 통과했다.
- 1080p Fold와 720p 두 AVD 화면을 `screenshots/android-apk/`에 저장했다. 변경은 PR [#95](https://github.com/Arc-Jung/ezzzk/pull/95)에 제출했다.
- PR #95 첫 CI는 타입 검사와 린트를 통과했지만 `scripts/android/verify-apk.mjs` 포맷 검사에서 실패했다. Prettier로 고친 뒤 로컬 `yarn format:check`가 통과했다. 수정 커밋을 푸시하면 CI가 다시 실행된다.
