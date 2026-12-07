import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, createElement, memo } from 'react';
import { createRoot } from 'react-dom/client';
vi.mock('./chatSourceMain.ts?script&module', () => ({ default: 'chatSource.js' }));
import { watchLatestChat } from './chatSource';
import { CHAT_SOURCE_CHANNEL, parseChatSourceReply } from './chatSourceProtocol';
import { readSubtitleSnapshot } from './chatMessages';

let stop: (() => void) | undefined;
afterEach(() => {
  stop?.();
  stop = undefined;
  document.body.replaceChildren();
  document.documentElement.classList.remove('theme_dark');
  document.getElementById('cm-chat-source-main')?.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('격리 환경의 최신 채팅 소스', () => {
  it('재생 재개 시 이전 스냅샷을 버리고 요청 제한 없이 새 클라이언트를 다시 읽는다', () => {
    vi.stubGlobal('chrome', {
      runtime: { getURL: (path: string) => `chrome-extension://test/${path}` },
    });
    const send = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const source = watchLatestChat(vi.fn());
    stop = source.dispose;
    source.refresh();
    const request = send.mock.calls[0]![0] as { id: string; path: string };
    window.dispatchEvent(
      new MessageEvent('message', {
        source: window,
        origin: location.origin,
        data: {
          ...request,
          channel: CHAT_SOURCE_CHANNEL,
          kind: 'snapshot',
          live: true,
          messages: [{ nickname: '시청자', text: '중단 전 채팅' }],
        },
      }),
    );
    expect(source.read()?.[0]?.text).toBe('중단 전 채팅');
    clock.mockReturnValue(1050);
    source.reset();
    expect(source.read()).toBeNull();
    source.refresh();
    expect(send).toHaveBeenCalledTimes(2);
  });
  it('시각이 앞선 채팅도 수신 목록 순서대로 밀려나며 시각 없는 새 채팅도 마지막에 표시한다', () => {
    document.body.innerHTML =
      '<aside id="aside-chatting"><div class="_wrapper_8lqsk_test"></div></aside>';
    const client: { messageLimitCount: number; messageList: { time?: number; content: string }[] } =
      {
        messageLimitCount: 200,
        messageList: [{ time: 999999, content: '계속 남던 메시지' }],
      };
    Object.assign(document.querySelector('aside > div')!, {
      __reactFiber$test: { memoizedProps: { client } },
    });
    for (let index = 1; index <= 12; index++) {
      client.messageList.push({
        time: index === 9 ? undefined : index,
        content: `새 채팅${index}`,
      });
      const messages = readSubtitleSnapshot().messages;
      expect(messages.at(-1)?.text).toBe(`새 채팅${index}`);
      expect(messages.map((message) => message.text)).toEqual(
        client.messageList.slice(-6).map((message) => message.content),
      );
      if (index >= 6)
        expect(messages.some((message) => message.text === '계속 남던 메시지')).toBe(false);
    }
    expect(client.messageList[0]?.content).toBe('계속 남던 메시지');
  });
  it('원본 DOM이 예전 채팅에 머물러도 최신 목록을 읽고 원본은 건드리지 않는다', () => {
    document.body.innerHTML =
      '<aside id="aside-chatting"><div class="_chatting_message_test">예전 채팅</div></aside>';
    const el = document.querySelector('aside > div')!;
    const client = {
      messageList: [{ time: 1, content: '새 채팅', profile: { nickname: '시청자' } }],
      messageLimitCount: 200,
    };
    Object.assign(el, { __reactFiber$test: { memoizedProps: { client } } });
    expect(readSubtitleSnapshot()).toEqual({
      live: true,
      messages: [{ nickname: '시청자', text: '새 채팅' }],
    });
    client.messageList = [{ time: 2, content: '다음 채팅', profile: { nickname: '새 시청자' } }];
    expect(readSubtitleSnapshot().messages.at(-1)?.text).toBe('다음 채팅');
    expect(el.textContent).toBe('예전 채팅');
    client.messageList = [];
    expect(readSubtitleSnapshot()).toEqual({ live: true, messages: [] });
  });

  it('채팅을 접어 메시지 DOM이 비어도 남아 있는 스크롤러에서 최신 목록을 읽는다', () => {
    document.body.innerHTML =
      '<aside id="aside-chatting"><div class="_wrapper_8lqsk_test"></div></aside>';
    Object.assign(document.querySelector('aside > div')!, {
      __reactFiber$test: {
        memoizedProps: {
          client: {
            messageLimitCount: 200,
            messageList: [{ time: 2, content: '접힌 뒤 새 채팅', profile: { nickname: '현재' } }],
          },
        },
      },
    });
    expect(readSubtitleSnapshot()).toEqual({
      live: true,
      messages: [{ nickname: '현재', text: '접힌 뒤 새 채팅' }],
    });
  });

  it('원본 채팅 DOM이 그대로여도 재접속 뒤 React가 연결한 새 클라이언트를 읽는다', () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    const aside = document.createElement('aside');
    aside.id = 'aside-chatting';
    document.body.appendChild(aside);
    const root = createRoot(aside);
    const makeClient = (text: string) => ({
      messageLimitCount: 200,
      messageList: [{ content: text }],
    });

    const Scroller = memo(() => createElement('div', { className: '_wrapper_8lqsk_test' }));
    function ChatList(_props: { client: ReturnType<typeof makeClient> }) {
      return createElement(Scroller);
    }
    try {
      act(() => root.render(createElement(ChatList, { client: makeClient('연결이 끊긴 목록') })));
      const scroller = aside.firstElementChild;
      expect(readSubtitleSnapshot().messages.at(-1)?.text).toBe('연결이 끊긴 목록');

      act(() =>
        root.render(createElement(ChatList, { client: makeClient('재접속 후 최신 채팅') })),
      );
      expect(aside.firstElementChild).toBe(scroller);
      expect(readSubtitleSnapshot().messages.at(-1)?.text).toBe('재접속 후 최신 채팅');

      act(() => root.render(createElement(ChatList, { client: makeClient('다시 연결된 채팅') })));
      expect(aside.firstElementChild).toBe(scroller);
      expect(readSubtitleSnapshot().messages.at(-1)?.text).toBe('다시 연결된 채팅');
    } finally {
      act(() => root.unmount());
    }
  });

  it('최신 이모티콘 메시지도 과거 문자열 채팅으로 되돌리지 않고 표시한다', () => {
    document.body.innerHTML =
      '<aside id="aside-chatting"><div class="_chatting_message_test">예전 채팅</div></aside>';
    Object.assign(document.querySelector('aside > div')!, {
      __reactFiber$test: {
        memoizedProps: {
          client: {
            messageLimitCount: 200,
            messageList: [
              { time: 1, content: '예전 채팅', profile: { nickname: '이전' } },
              {
                time: 2,
                content: ['새 ', { type: 'img', props: { alt: '웃음', src: 'not forwarded' } }],
                profile: { nickname: '현재' },
              },
            ],
          },
        },
      },
    });
    expect(readSubtitleSnapshot().messages.at(-1)).toEqual({ nickname: '현재', text: '새 웃음' });
  });

  it('원본 스트리머 이모티콘과 테마별 닉네임 색상을 최신 목록에서 보존한다', () => {
    const src =
      'https://nng-phinf.pstatic.net/glive/subscription/emoji/channel/1/emote.gif?type=f60_60';
    document.body.innerHTML =
      '<aside id="aside-chatting"><div class="_wrapper_8lqsk_test"></div></aside>';
    Object.assign(document.querySelector('aside > div')!, {
      __reactFiber$test: {
        memoizedProps: {
          client: {
            messageLimitCount: 200,
            messageList: [
              {
                time: 1,
                profile: { nickname: '스트리머 팬' },
                displayNicknameColor: { dark: '#9FCE8E', light: '#1C8B13' },
                content: ['안녕 ', { type: 'img', props: { src, title: '팬이모티콘' } }, ' 반가워'],
              },
            ],
          },
        },
      },
    });
    document.documentElement.classList.add('theme_dark');
    const dark = readSubtitleSnapshot().messages[0]!;
    expect(dark).toEqual({
      nickname: '스트리머 팬',
      text: '안녕 팬이모티콘 반가워',
      nicknameColor: '#9FCE8E',
      parts: [
        { type: 'text', text: '안녕 ' },
        { type: 'emoticon', src, alt: '팬이모티콘' },
        { type: 'text', text: ' 반가워' },
      ],
    });
    const reply = parseChatSourceReply({
      channel: CHAT_SOURCE_CHANNEL,
      kind: 'snapshot',
      id: 'new',
      path: '/',
      live: true,
      messages: [dark],
    });
    expect(reply?.messages[0]).toEqual(dark);
    document.documentElement.classList.remove('theme_dark');
    expect(readSubtitleSnapshot().messages[0]?.nicknameColor).toBe('#1C8B13');
  });

  it('프로토콜의 외부 이미지와 CSS 삽입은 텍스트로 대체한다', () => {
    const reply = parseChatSourceReply({
      channel: CHAT_SOURCE_CHANNEL,
      kind: 'snapshot',
      id: 'safe',
      path: '/',
      live: true,
      messages: [
        {
          nickname: '시청자',
          text: '웃음',
          nicknameColor: 'red;background:url(x)',
          parts: [{ type: 'emoticon', src: 'https://example.com/a.png', alt: '웃음' }],
        },
      ],
    });
    expect(reply?.messages).toEqual([{ nickname: '시청자', text: '웃음' }]);
  });

  it('현재 요청·현재 경로·같은 프레임 응답만 적용하고 해제 후에는 받지 않는다', () => {
    vi.stubGlobal('chrome', {
      runtime: { getURL: (path: string) => `chrome-extension://test/${path}` },
    });
    const send = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
    const changed = vi.fn();
    const source = watchLatestChat(changed);
    stop = source.dispose;
    source.refresh();
    source.refresh();
    expect(send).toHaveBeenCalledTimes(1);
    const request = send.mock.calls[0]![0] as { id: string; path: string };
    const reply = {
      channel: CHAT_SOURCE_CHANNEL,
      kind: 'snapshot',
      ...request,
      live: true,
      messages: [{ nickname: '새 시청자', text: '새 메시지' }],
    };
    // request.kind는 read이므로 응답 종류를 다시 지정한다.
    reply.kind = 'snapshot';
    const receive = (data: unknown, origin = location.origin, from: MessageEventSource = window) =>
      window.dispatchEvent(new MessageEvent('message', { data, origin, source: from }));
    receive({ ...reply, id: 'old-session' });
    receive(reply, 'https://example.com');
    receive({ ...reply, path: '/another-channel' });
    expect(source.read()).toBeNull();
    receive(reply);
    expect(source.read()).toEqual(reply.messages);
    expect(changed).toHaveBeenCalledTimes(1);
    receive(reply);
    expect(changed).toHaveBeenCalledTimes(1);
    source.dispose();
    receive({ ...reply, messages: [] });
    expect(source.read()).toBeNull();
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('응답이 끊기면 캐시를 비우고 이전 응답을 무시한 채 새 요청으로 복구한다', () => {
    vi.stubGlobal('chrome', {
      runtime: { getURL: (path: string) => `chrome-extension://test/${path}` },
    });
    const send = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const source = watchLatestChat(vi.fn());
    stop = source.dispose;
    const reply = (request: unknown, text: string) =>
      window.dispatchEvent(
        new MessageEvent('message', {
          source: window,
          origin: location.origin,
          data: {
            ...(request as object),
            kind: 'snapshot',
            live: true,
            messages: [{ nickname: '', text }],
          },
        }),
      );

    source.refresh();
    const request = send.mock.lastCall?.[0];
    reply(request, '끊기기 전 채팅');
    const script = document.getElementById('cm-chat-source-main');
    clock.mockReturnValue(2000);
    source.refresh();
    clock.mockReturnValue(7100);
    source.refresh();

    expect(source.read()).toBeNull();
    expect(document.getElementById('cm-chat-source-main')).not.toBe(script);
    reply(request, '뒤늦게 도착한 예전 채팅');
    expect(source.read()).toBeNull();
    reply(send.mock.lastCall?.[0], '복구 후 채팅');
    expect(source.read()?.at(-1)?.text).toBe('복구 후 채팅');
  });

  it('같은 목록이 반복 응답되면 조용한 채팅을 응답 끊김으로 보지 않는다', () => {
    vi.stubGlobal('chrome', {
      runtime: { getURL: (path: string) => `chrome-extension://test/${path}` },
    });
    const send = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
    const clock = vi.spyOn(performance, 'now');
    const onChange = vi.fn();
    const source = watchLatestChat(onChange);
    stop = source.dispose;
    const script = document.getElementById('cm-chat-source-main');
    for (let time = 1000; time <= 10000; time += 1000) {
      clock.mockReturnValue(time);
      source.refresh();
      window.dispatchEvent(
        new MessageEvent('message', {
          source: window,
          origin: location.origin,
          data: {
            ...send.mock.lastCall?.[0],
            kind: 'snapshot',
            live: true,
            messages: [{ nickname: '', text: '마지막 채팅' }],
          },
        }),
      );
    }
    expect(source.read()?.at(-1)?.text).toBe('마지막 채팅');
    expect(document.getElementById('cm-chat-source-main')).toBe(script);
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('소스 모듈 로드가 실패하면 다음 갱신에서 재시도한다', () => {
    vi.stubGlobal('chrome', {
      runtime: { getURL: (path: string) => `chrome-extension://test/${path}` },
    });
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const source = watchLatestChat(vi.fn());
    stop = source.dispose;
    const failed = document.getElementById('cm-chat-source-main')!;
    failed.dispatchEvent(new Event('error'));
    source.refresh();
    expect(document.getElementById('cm-chat-source-main')).toBe(failed);
    clock.mockReturnValue(7000);
    source.refresh();
    const retry = document.getElementById('cm-chat-source-main');
    expect(retry).not.toBe(failed);
    expect(retry).not.toBeNull();
    expect((retry as HTMLScriptElement).src).not.toBe((failed as HTMLScriptElement).src);
  });

  it('시스템 시각이 뒤로 변경돼도 최신 채팅 요청을 계속 보낸다', () => {
    vi.stubGlobal('chrome', {
      runtime: { getURL: (path: string) => `chrome-extension://test/${path}` },
    });
    const send = vi.spyOn(window, 'postMessage').mockImplementation(() => {});
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
    const wall = vi.spyOn(Date, 'now').mockReturnValue(10000);
    const source = watchLatestChat(vi.fn());
    stop = source.dispose;
    source.refresh();
    clock.mockReturnValue(2000);
    wall.mockReturnValue(100);
    source.refresh();
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('오버레이로 넘기는 데이터는 제한된 닉네임·본문만 포함한다', () => {
    const reply = parseChatSourceReply({
      channel: CHAT_SOURCE_CHANNEL,
      kind: 'snapshot',
      id: '1',
      path: '/',
      live: true,
      messages: [
        { nickname: 'x'.repeat(200), text: '<img src=x>'.repeat(200), ignored: 'not forwarded' },
      ],
    });
    expect(reply?.messages[0]?.nickname).toHaveLength(100);
    expect(reply?.messages[0]?.text).toHaveLength(1000);
    expect(Object.keys(reply!.messages[0]!)).toEqual(['nickname', 'text']);
    expect(parseChatSourceReply({ ...reply, messages: [{ nickname: 'x', text: {} }] })).toBeNull();
    expect(
      parseChatSourceReply({ ...reply, messages: Array(7).fill({ nickname: 'x', text: 'y' }) }),
    ).toBeNull();
  });
});
