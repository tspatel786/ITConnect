// ITConnect Chat Audio & Notification Coordinator
// Synthesizes Web Audio chimes without external mp3 dependencies,
// coordinates cross-tab notification claiming via Web Locks API,
// and manages browser desktop notifications.

let audioCtx: AudioContext | null = null;
let audioUnlocked = false;

/** Browsers require a user gesture before playing audio */
export function installAudioUnlock() {
  if (typeof window === 'undefined' || audioUnlocked) return;

  const unlock = () => {
    try {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return;
      audioCtx = audioCtx || new AC();
      void audioCtx.resume().then(() => {
        audioUnlocked = audioCtx?.state === 'running';
      });
    } catch {
      // AudioContext unavailable
    }
    if (audioUnlocked) {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    }
  };

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

export const isAudioReady = () => audioUnlocked && audioCtx?.state === 'running';

/** Short, pleasant two-note notification chime synthesized with Web Audio API (A5 -> E6) */
export function playChime(): boolean {
  if (!audioCtx) return false;
  if (audioCtx.state !== 'running') {
    const c = audioCtx;
    void c.resume().then(() => {
      if (c.state === 'running') synthChime(c);
    });
    return true;
  }
  synthChime(audioCtx);
  return true;
}

function synthChime(ctx: AudioContext) {
  const now = ctx.currentTime;
  const notes: [number, number][] = [[880, 0], [1318.5, 0.11]]; // A5 (880Hz) -> E6 (1318.5Hz)

  for (const [freq, offset] of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.value = freq;

    gain.gain.setValueAtTime(0.0001, now + offset);
    gain.gain.exponentialRampToValueAtTime(0.18, now + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.32);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now + offset);
    osc.stop(now + offset + 0.35);
  }
}

const SEEN_NOTIFY_KEY = 'itconnect-notified-msgs';

function readSeenMessages(): string[] {
  try {
    return JSON.parse(localStorage.getItem(SEEN_NOTIFY_KEY) || '[]');
  } catch {
    return [];
  }
}

function claimLocalMessage(id: string): boolean {
  const seen = readSeenMessages();
  if (seen.includes(id)) return false;
  try {
    localStorage.setItem(SEEN_NOTIFY_KEY, JSON.stringify([...seen.slice(-199), id]));
  } catch {
    // LocalStorage full or private browsing
  }
  return true;
}

/**
 * Atomically claims the right to play sound/notify for a message across all open tabs.
 * Uses Web Locks API to serialize check-and-set on shared localStorage.
 */
export async function claimNotification(messageId: string): Promise<boolean> {
  const locks = (navigator as Navigator & { locks?: LockManager }).locks;
  if (locks?.request) {
    return locks.request('itconnect-chat-notify', () => claimLocalMessage(messageId));
  }
  return claimLocalMessage(messageId);
}

export function browserNotificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export async function requestBrowserPermission(): Promise<NotificationPermission> {
  if (!browserNotificationsSupported()) return 'denied';
  if (Notification.permission !== 'default') return Notification.permission;
  return Notification.requestPermission();
}

export function showBrowserNotification(
  title: string,
  options?: NotificationOptions,
  onClick?: () => void
): Notification | null {
  if (!browserNotificationsSupported() || Notification.permission !== 'granted') return null;

  try {
    const n = new Notification(title, {
      icon: '/logo.png',
      badge: '/badge.png',
      ...options,
    });

    n.onclick = () => {
      window.focus();
      n.close();
      onClick?.();
    };

    return n;
  } catch {
    return null;
  }
}
