// localStorage에 JSON으로 저장한다. 맥 앱(Tauri)의 웹뷰도 같은 저장소를 쓴다.
const PREFIX = 'ca:';

export function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw == null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

export function save(key: string, value: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* 저장 공간이 없으면 저장만 건너뛴다 */
  }
}

export function remove(key: string): void {
  localStorage.removeItem(PREFIX + key);
}

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
