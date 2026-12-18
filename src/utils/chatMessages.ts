/** 페이지의 채팅 데이터에서 표시용 닉네임·본문·이모티콘만 읽는다. */
import { CHZZK } from '../constants/class';
import { normalizeText } from './dom';
import { findChatClient, readChatMessage } from './reactFiber';
import { emoticonUrl, nicknameColor, subtitleParts, type SubtitlePart } from './chatPresentation';
export type SubtitleMessage = {
  nickname: string;
  text: string;
  parts?: SubtitlePart[];
  nicknameColor?: string;
};

/** CSS 모듈 해시가 바뀌어도 목록 끝 표시가 남는 채팅 스크롤러를 찾는다. */
export function findSubtitleChatScroller(root: ParentNode): HTMLElement | null {
  const listEnd = root.querySelector(
    '#aside-chatting [class*="_wrapper_"] > [class*="_list_bottom_"]',
  );
  return listEnd?.parentElement ?? root.querySelector<HTMLElement>(CHZZK.chatScroller);
}

/** React 노드·문자열에서 원본 순서대로 텍스트와 이모티콘만 읽는다. */
function contentParts(value: unknown): SubtitlePart[] {
  const parts: SubtitlePart[] = [];
  let visited = 0;
  function visit(value: unknown, depth = 0): void {
    if (++visited > 64 || depth > 8) return;
    if (typeof value === 'string') {
      parts.push({ type: 'text', text: value.slice(0, 1000) });
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value.slice(0, 64)) visit(item, depth + 1);
      return;
    }
    if (!value || typeof value !== 'object') return;
    const node = value as Record<string, unknown>;
    if (!node.props || typeof node.props !== 'object') return;
    const fields = node.props as Record<string, unknown>;
    if (node.type === 'img') {
      const label = fields.alt ?? fields.title;
      const alt = typeof label === 'string' && label ? label.slice(0, 100) : '[이모티콘]';
      const src = emoticonUrl(fields.src);
      parts.push(src ? { type: 'emoticon', src, alt } : { type: 'text', text: alt });
    } else visit(fields.children, depth + 1);
  }
  visit(value);
  return parts;
}

function subtitleMessage(
  nickname: string,
  rawParts: SubtitlePart[],
  color?: string,
): SubtitleMessage | null {
  const text = normalizeText(
    rawParts.map((part) => (part.type === 'text' ? part.text : part.alt)).join(''),
  ).slice(0, 1000);
  if (!text) return null;
  const parts = subtitleParts(rawParts);
  const safeColor = nicknameColor(color);
  return {
    nickname: normalizeText(typeof nickname === 'string' ? nickname : '').slice(0, 100),
    text,
    ...(parts ? { parts } : {}),
    ...(safeColor ? { nicknameColor: safeColor } : {}),
  };
}

/** React 데이터가 보이지 않는 확장 격리 환경에서도 본문과 닉네임을 분리한다. */
export function readSubtitleSnapshot(root: ParentNode = document): {
  live: boolean;
  messages: SubtitleMessage[];
} {
  const nodes = root.querySelectorAll(CHZZK.chatMessage);
  const anchor = nodes[nodes.length - 1];
  // 접힌 채팅은 행이 없어도 스크롤러와 목록 끝 표시가 남는다.
  const currentScroller = findSubtitleChatScroller(root);
  const scroller = root.querySelector(CHZZK.chatScroller);
  const client =
    (currentScroller && findChatClient(currentScroller)) ||
    (scroller && scroller !== currentScroller && findChatClient(scroller)) ||
    (anchor && findChatClient(anchor));
  const history = client?.messageList;
  if (history !== undefined) {
    // 원본 목록은 수신 순서다. 메시지 시각은 역전·누락될 수 있어 정렬 기준으로 쓰면
    // 시각이 앞선 과거 메시지가 계속 하단에 남고 새 메시지는 그 위로 끼어든다.
    const messages = history.slice(-6).flatMap((message) => {
      const dark = document.documentElement.classList.contains('theme_dark');
      const color = dark ? message.displayNicknameColor?.dark : message.displayNicknameColor?.light;
      const result = subtitleMessage(
        message.profile?.nickname ?? '',
        contentParts(message.content),
        color,
      );
      return result ? [result] : [];
    });
    return { live: true, messages };
  }
  return { live: false, messages: domSubtitleMessages(nodes, true) };
}

/** React 목록의 정체 여부를 확인할 때는 원본 화면에 실제로 그려진 행만 읽는다. */
export function readSubtitleDomMessages(root: ParentNode): SubtitleMessage[] {
  return domSubtitleMessages(root.querySelectorAll(CHZZK.chatMessage), false);
}

function domSubtitleMessages(nodes: NodeListOf<Element>, useReact: boolean): SubtitleMessage[] {
  // 가상 목록은 DOM 순서와 표시 순서가 다를 수 있다. 화면 아래쪽의 최신 메시지를 읽는다.
  const ordered = Array.from(nodes)
    .map((node) => ({ node, top: node.getBoundingClientRect().top }))
    .sort((a, b) => a.top - b.top);
  return ordered.slice(-6).flatMap(({ node }) => {
    const message = useReact ? readChatMessage(node) : null;
    const author = node.querySelector('[class*="_nickname_"]');
    const nickname = message?.profile?.nickname ?? normalizeText(author?.textContent);
    const dark = document.documentElement.classList.contains('theme_dark');
    const nativeColor = dark
      ? message?.displayNicknameColor?.dark
      : message?.displayNicknameColor?.light;
    const color = nativeColor ?? (author ? getComputedStyle(author).color : undefined);
    if (message?.content !== undefined) {
      const result = subtitleMessage(nickname, contentParts(message.content), color);
      return result ? [result] : [];
    }
    const copy = node.cloneNode(true) as Element;
    copy.querySelectorAll('button, [class*="_nickname_"]').forEach((element) => element.remove());
    const rawParts: SubtitlePart[] = [];
    let visited = 0;
    function visit(element: Node, depth = 0): void {
      if (++visited > 128 || depth > 12) return;
      if (element.nodeType === Node.TEXT_NODE) {
        rawParts.push({ type: 'text', text: (element.textContent ?? '').slice(0, 1000) });
        return;
      }
      if (element instanceof HTMLImageElement) {
        const alt = element.alt || element.title || '[이모티콘]';
        const src = emoticonUrl(element.currentSrc || element.src);
        rawParts.push(src ? { type: 'emoticon', src, alt } : { type: 'text', text: alt });
        return;
      }
      for (const child of element.childNodes) visit(child, depth + 1);
    }
    visit(copy);
    const result = subtitleMessage(nickname, rawParts, color);
    return result ? [result] : [];
  });
}

export function readSubtitleMessages(root: ParentNode = document): SubtitleMessage[] {
  return readSubtitleSnapshot(root).messages;
}
