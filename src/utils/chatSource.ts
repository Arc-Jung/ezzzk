/// <reference types="@crxjs/vite-plugin/client" />
import sourceFile from './chatSourceMain.ts?script&module';
import type { SubtitleMessage } from './chatMessages';
import { CHAT_SOURCE_CHANNEL, parseChatSourceReply } from './chatSourceProtocol';

const SCRIPT_ID = 'cm-chat-source-main';
const SOURCE_RETRY_MS = 5000;
let serial = 0;

/** 실패한 모듈 URL은 브라우저가 캐시하므로 재시도에는 새 URL을 쓴다. */
function ensureSourceScript(retry = false) {
  const previous = document.getElementById(SCRIPT_ID);
  if (previous) {
    const retryAt = previous.dataset['retryAt'];
    if (retryAt === undefined ? !retry : performance.now() < Number(retryAt)) return;
    previous.remove();
  }
  const script = document.createElement('script');
  script.id = SCRIPT_ID;
  script.type = 'module';
  const url = new URL(chrome.runtime.getURL(sourceFile));
  url.searchParams.set('attempt', String(++serial));
  script.src = url.href;
  script.addEventListener(
    'error',
    () => {
      // 일시적인 로드 실패로 과거 DOM 채팅에 영구 고정되지 않게 복구한다.
      script.dataset['retryAt'] = String(performance.now() + SOURCE_RETRY_MS);
    },
    { once: true },
  );
  document.documentElement.appendChild(script);
}

/** 격리된 content script가 원본 채팅 스크롤과 무관한 최신 목록을 구독한다. */
export function watchLatestChat(onChange: () => void) {
  let id = `${Date.now()}:${++serial}`;
  const path = location.pathname;
  let current: SubtitleMessage[] | null = null;
  let previous = '';
  let lastRequest = -Infinity;
  let unansweredSince: number | null = null;
  let disposed = false;
  const clearSnapshot = () => {
    id = `${Date.now()}:${++serial}`;
    current = null;
    previous = '';
    unansweredSince = null;
  };
  const receive = (event: MessageEvent<unknown>) => {
    if (disposed || event.source !== window || event.origin !== location.origin) return;
    const reply = parseChatSourceReply(event.data);
    if (!reply || reply.id !== id || reply.path !== path || location.pathname !== path) return;
    unansweredSince = null;
    const next = reply.live ? reply.messages : null;
    const signature = JSON.stringify(next);
    current = next;
    if (signature !== previous) {
      previous = signature;
      onChange();
    }
  };
  window.addEventListener('message', receive);
  ensureSourceScript();
  return {
    read: () => current,
    /** 재접속·플레이어 교체 뒤 이전 클라이언트의 스냅샷을 재사용하지 않는다. */
    reset() {
      clearSnapshot();
      lastRequest = -Infinity;
    },
    refresh() {
      const now = performance.now();
      if (disposed || location.pathname !== path || now - lastRequest < 200) return;
      lastRequest = now;
      const timedOut = unansweredSince !== null && now - unansweredSince >= SOURCE_RETRY_MS;
      if (timedOut) clearSnapshot();
      unansweredSince ??= now;
      ensureSourceScript(timedOut);
      window.postMessage({ channel: CHAT_SOURCE_CHANNEL, kind: 'read', id, path }, location.origin);
    },
    dispose() {
      disposed = true;
      window.removeEventListener('message', receive);
      current = null;
    },
  };
}
