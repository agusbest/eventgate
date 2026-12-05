/**
 * Offline queue for gate scans, persisted in localStorage so it survives a reload or a dead battery.
 * Replaying a scan is safe: the server's check-in is idempotent.
 */
const KEY = "eventgate.scanQueue";

export interface QueuedScan {
  token: string;
  scannedAt: number;
}

export function loadQueue(): QueuedScan[] {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as QueuedScan[]) : [];
  } catch {
    return [];
  }
}

function save(queue: QueuedScan[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(queue));
  } catch {
    /* storage unavailable or full */
  }
}

export function enqueueScan(token: string): number {
  const queue = loadQueue();
  if (!queue.some((item) => item.token === token)) {
    queue.push({ token, scannedAt: Date.now() });
    save(queue);
  }
  return queue.length;
}

export function removeScan(token: string) {
  save(loadQueue().filter((item) => item.token !== token));
}
