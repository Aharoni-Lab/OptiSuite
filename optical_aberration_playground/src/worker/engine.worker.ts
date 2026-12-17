/// <reference lib="webworker" />
import { computeBundle, transferables } from '../engine/compute';
import { WORKER_FUNCTIONS } from './tasks';

self.onmessage = (ev: MessageEvent) => {
  const { id, fn, args } = ev.data as { id: number; fn: string; args: any };
  try {
    let result: any;
    if (fn === 'bundle') result = computeBundle(args.cfg, args.opts);
    else {
      const f = (WORKER_FUNCTIONS as any)[fn];
      if (!f) throw new Error(`unknown worker function ${fn}`);
      result = f(args, (p: number) => (self as any).postMessage({ id, progress: p }));
    }
    (self as any).postMessage({ id, result }, transferables(result));
  } catch (e: any) {
    (self as any).postMessage({ id, error: String(e?.stack ?? e) });
  }
};
