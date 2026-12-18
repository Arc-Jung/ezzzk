import type { SubtitleMessage } from '../utils/chatMessages';

const STALLED_FEED_MS = 3000;

function sameMessage(a: SubtitleMessage, b: SubtitleMessage): boolean {
  return a.text === b.text && (!a.nickname || !b.nickname || a.nickname === b.nickname);
}

/** 조용한 채팅과 멈춘 목록을 구별하기 위해 원본 채팅의 최신 줄이 실제로 움직였는지 확인한다. */
export function watchSubtitleFeedHealth() {
  let bridgeSignature = '';
  let previousNativeTail: SubtitleMessage | undefined;
  let mismatchSince: number | null = null;
  let fallback: SubtitleMessage[] | null = null;

  return {
    read: () => fallback,
    reset() {
      bridgeSignature = '';
      previousNativeTail = undefined;
      mismatchSince = null;
      fallback = null;
    },
    check(bridge: SubtitleMessage[] | null, native: SubtitleMessage[] | null) {
      const signature = JSON.stringify(bridge);
      if (signature !== bridgeSignature) {
        bridgeSignature = signature;
        mismatchSince = null;
        fallback = null;
      }
      const tail = native?.at(-1);
      if (!bridge || !tail || bridge.some((message) => sameMessage(message, tail))) {
        mismatchSince = null;
        if (bridge && tail) fallback = null;
      } else {
        const now = performance.now();
        if (previousNativeTail && !sameMessage(tail, previousNativeTail)) mismatchSince ??= now;
        if (fallback || (mismatchSince !== null && now - mismatchSince >= STALLED_FEED_MS)) {
          fallback = native;
        }
      }
      previousNativeTail = tail;
    },
  };
}
