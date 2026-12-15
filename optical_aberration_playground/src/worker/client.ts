/**
 * Worker client: one worker per channel, latest-request-wins (stale requests are dropped while busy).
 * Requests that carry the same key are coalesced: every caller waiting on an identical computation
 * receives the same result, and the last finished result is reused for a later identical request.
 */
import { useEffect, useRef, useState } from 'react';

type Waiter = { resolve: (v: any) => void; reject: (e: any) => void; onProgress?: (p: number) => void };
type Pending = { fn: string; args: any; key?: string; waiters: Waiter[] };

class Channel {
  worker: Worker;
  busy = false;
  next: Pending | null = null;
  current: (Pending & { id: number }) | null = null;
  seq = 0;
  last: { fn: string; key: string; result: any } | null = null;
  constructor() {
    this.worker = new Worker(new URL('./engine.worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (ev) => {
      const { id, result, error, progress } = ev.data;
      const cur = this.current;
      if (!cur || cur.id !== id) return;
      if (progress !== undefined) { for (const w of cur.waiters) w.onProgress?.(progress); return; }
      this.busy = false; this.current = null;
      if (error) { for (const w of cur.waiters) w.reject(new Error(error)); }
      else {
        if (cur.key !== undefined) this.last = { fn: cur.fn, key: cur.key, result };
        for (const w of cur.waiters) w.resolve(result);
      }
      this.pump();
    };
  }
  submit(fn: string, args: any, key: string | undefined, w: Waiter) {
    const same = (p: { fn: string; key?: string } | null) => !!p && key !== undefined && p.fn === fn && p.key === key;
    if (same(this.last) && !this.next && !this.current) { w.resolve(this.last!.result); return; }
    if (same(this.next)) { this.next!.waiters.push(w); return; }
    if (same(this.current) && !this.next) { this.current!.waiters.push(w); return; }
    if (this.next) for (const x of this.next.waiters) x.reject(new StaleError());
    this.next = { fn, args, key, waiters: [w] };
    this.pump();
  }
  pump() {
    if (this.busy || !this.next) return;
    const p = this.next; this.next = null;
    const id = ++this.seq;
    this.current = { ...p, id };
    this.busy = true;
    this.worker.postMessage({ id, fn: p.fn, args: p.args });
  }
}

export class StaleError extends Error { constructor() { super('stale'); } }

const channels = new Map<string, Channel>();

export function runInWorker<T = any>(channel: string, fn: string, args: any, onProgress?: (p: number) => void, key?: string): Promise<T> {
  let ch = channels.get(channel);
  if (!ch) { ch = new Channel(); channels.set(channel, ch); }
  return new Promise((resolve, reject) => ch!.submit(fn, args, key, { resolve, reject, onProgress }));
}

/** React hook: recompute `fn(args)` in a worker whenever `key` changes; returns the latest result. */
export function useWorker<T>(channel: string, fn: string, args: any, key: string, enabled = true, debounceMs = 0) {
  const [state, setState] = useState<{ data: T | null; busy: boolean; error: string | null; progress: number }>({ data: null, busy: false, error: null, progress: 0 });
  const argsRef = useRef(args);
  argsRef.current = args;
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const t = setTimeout(() => {
      setState((s) => ({ ...s, busy: true, progress: 0 }));
      runInWorker<T>(channel, fn, argsRef.current, (p) => alive && setState((s) => ({ ...s, progress: p })), key)
        .then((data) => { if (alive) setState({ data, busy: false, error: null, progress: 1 }); })
        .catch((e) => { if (alive && !(e instanceof StaleError)) setState((s) => ({ ...s, busy: false, error: String(e.message ?? e) })); });
    }, debounceMs);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);
  return state;
}
