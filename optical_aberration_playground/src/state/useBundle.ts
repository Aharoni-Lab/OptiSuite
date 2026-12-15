import { useMemo } from 'react';
import { useWorker } from '../worker/client';
import type { Bundle } from '../engine/compute';
import type { OpticalConfig } from '../engine/config';
import { useStore, type ConfigId } from './store';

/** Full workspace computation for a configuration, in its own worker channel. */
export function useBundleFor(cfg: OpticalConfig, channel: string, opts: { throughFocus?: boolean } = {}) {
  const key = useMemo(() => JSON.stringify(cfg) + JSON.stringify(opts), [cfg, opts]);
  return useWorker<Bundle>(channel, 'bundle', { cfg, opts }, key, true, 30);
}

export function useBundle(id?: ConfigId) {
  const active = useStore((s) => s.active);
  const cfg = useStore((s) => s.configs[id ?? active]);
  return { cfg, ...useBundleFor(cfg, `bundle-${id ?? active}`) };
}
