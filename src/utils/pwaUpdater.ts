import { registerSW } from 'virtual:pwa-register';

type Listener = (needRefresh: boolean) => void;

let needRefreshState = false;
let updateFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
const listeners = new Set<Listener>();

function notify() {
  listeners.forEach((cb) => cb(needRefreshState));
}

export function initPwaUpdater(): void {
  if (typeof window === 'undefined') return;
  updateFn = registerSW({
    immediate: true,
    onNeedRefresh() {
      needRefreshState = true;
      notify();
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      // Periodically check for newly deployed service worker builds (every 30 mins)
      setInterval(() => {
        void registration.update();
      }, 30 * 60 * 1000);
    },
  });
}

export function subscribePwaUpdate(listener: Listener): () => void {
  listeners.add(listener);
  listener(needRefreshState);
  return () => {
    listeners.delete(listener);
  };
}

export async function applyPwaUpdate(): Promise<void> {
  if (updateFn) {
    await updateFn(true);
  } else if (typeof window !== 'undefined') {
    window.location.reload();
  }
}

export function dismissPwaUpdate(): void {
  needRefreshState = false;
  notify();
}
