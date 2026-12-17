/**
 * 폰 두 대 연결. 안드로이드 앱에서는 Kotlin NearbyPlugin(블루투스 등)을,
 * 개발 중 브라우저에서는 같은 기기의 다른 탭과 BroadcastChannel로 잇는다(시험용).
 */
export type Msg = { t: string; [k: string]: unknown };
export type LinkState = 'searching' | 'connected' | 'lost';

export interface Link {
  host: boolean;
  send(m: Msg): void;
  on(fn: (m: Msg) => void): () => void;
  onState(fn: (s: LinkState) => void): () => void;
  close(): void;
}

type Invoke = (cmd: string, args?: unknown) => Promise<unknown>;
const tauri = (globalThis as { __TAURI_INTERNALS__?: { invoke: Invoke } }).__TAURI_INTERNALS__;
const isAndroid = /Android/i.test(navigator.userAgent);

/** 이 기기에서 쓸 수 있는 연결 방식 */
export function linkKind(): 'nearby' | 'tabs' | null {
  if (tauri && isAndroid) return 'nearby';
  if (import.meta.env.DEV) return 'tabs';
  return null;
}

/** 연결을 연다. 상대를 찾으면 onState('connected')가 불린다. */
export async function openLink(host: boolean, name: string): Promise<Link> {
  const kind = linkKind();
  if (kind === 'nearby') return nearbyLink(host, name);
  if (kind === 'tabs') return tabLink(host);
  throw new Error('이 기기에서는 폰 두 대 대전을 못 해요');
}

function hub(host: boolean, send: (m: Msg) => void, close: () => void) {
  const msgFns = new Set<(m: Msg) => void>();
  const stateFns = new Set<(s: LinkState) => void>();
  let state: LinkState = 'searching';
  const link: Link = {
    host,
    send,
    on(fn) {
      msgFns.add(fn);
      return () => msgFns.delete(fn);
    },
    onState(fn) {
      stateFns.add(fn);
      fn(state);
      return () => stateFns.delete(fn);
    },
    close,
  };
  return {
    link,
    gotMsg: (m: Msg) => msgFns.forEach((f) => f(m)),
    setState: (s: LinkState) => {
      state = s;
      stateFns.forEach((f) => f(s));
    },
  };
}

async function nearbyLink(host: boolean, name: string): Promise<Link> {
  const call = (cmd: string, args: unknown = {}) => tauri!.invoke('nearby_call', { cmd, args });
  let open = true;
  const h = hub(
    host,
    (m) => void call('send', { text: JSON.stringify(m) }).catch(() => {}),
    () => {
      open = false;
      void call('stop').catch(() => {});
    },
  );
  await call('start', { host, name });
  // 받은 것 가져오기(오래 기다리는 호출을 계속 반복)
  (async () => {
    while (open) {
      try {
        const r = (await call('next')) as { items: { state?: LinkState; text?: string }[] };
        for (const it of r.items) {
          if (it.state) h.setState(it.state);
          if (it.text) h.gotMsg(JSON.parse(it.text) as Msg);
        }
      } catch {
        await new Promise((res) => setTimeout(res, 500));
      }
    }
  })();
  return h.link;
}

function tabLink(host: boolean): Promise<Link> {
  const ch = new BroadcastChannel('cloud-arcade-duo');
  let connected = false;
  const h = hub(host, (m) => ch.postMessage(m), () => {
    ch.postMessage({ t: '_bye' });
    ch.close();
  });
  ch.onmessage = (e) => {
    const m = e.data as Msg;
    if (m.t === '_join' && host && !connected) {
      connected = true;
      ch.postMessage({ t: '_ok' });
      h.setState('connected');
    } else if (m.t === '_ok' && !host && !connected) {
      connected = true;
      h.setState('connected');
    } else if (m.t === '_bye') {
      if (connected) h.setState('lost');
    } else if (connected && !m.t.startsWith('_')) {
      h.gotMsg(m);
    }
  };
  if (!host) ch.postMessage({ t: '_join' });
  return Promise.resolve(h.link);
}
