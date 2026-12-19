/**
 * Config A / Config B switch in the top bar, with a short explanation that appears on hover or
 * keyboard focus: what the two configurations are, which one is being edited, and what each holds.
 */
import { useRef, useState } from 'react';
import { useStore, type ConfigId } from '../state/store';
import type { OpticalConfig } from '../engine/config';

const SEIDEL_NAMES: Record<string, string> = {
  W020: 'defocus', W040: 'spherical', W131: 'coma', W222: 'astigmatism', W220: 'field curvature', W311: 'distortion',
};

/** One-line summary of a configuration: wavelength, aperture, focal length and the aberrations it contains. */
export function configSummary(c: OpticalConfig): { optics: string; aberrations: string } {
  const s = c.system;
  const ap = s.apertureKind === 'fnum' ? `f/${s.apertureValue}`
    : s.apertureKind === 'EPD' ? `pupil ${s.apertureValue} mm`
    : s.apertureKind === 'NAimg' ? `NA ${s.apertureValue} (image)` : `NA ${s.apertureValue} (object)`;
  const lam = c.polychromatic ? `${c.wavelengths.length} wavelengths` : `λ = ${Math.round(c.wavelength * 1000)} nm`;
  const optics = `${lam}, ${ap}, f = ${s.focalLength} mm`;
  const seidel = Object.entries(c.classical).filter(([, v]) => Math.abs(v) > 1e-9)
    .map(([k, v]) => `${SEIDEL_NAMES[k] ?? k} ${+(v / c.wavelength).toFixed(2)}λ`);
  const nz = Object.values(c.zernike).filter((v) => Math.abs(v) > 1e-9).length;
  if (nz) seidel.push(`${nz} Zernike term${nz > 1 ? 's' : ''}`);
  return { optics, aberrations: seidel.length ? seidel.join(', ') : 'no aberrations (perfect lens)' };
}

export function ConfigSwitch() {
  const active = useStore((s) => s.active);
  const setActive = useStore((s) => s.setActive);
  const configs = useStore((s) => s.configs);
  const setModule = useStore((s) => s.setModule);
  const [open, setOpen] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const show = () => { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setOpen(true), 250); };
  const hide = () => { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setOpen(false), 200); };
  return (
    <div className="cfg-switch" onMouseEnter={show} onMouseLeave={hide} onFocus={show} onBlur={hide}
      onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
      <div className="segmented small" role="group" aria-label="Configuration being edited" aria-describedby="cfg-pop">
        {(['A', 'B'] as const).map((id) => <button key={id} className={active === id ? 'on' : ''} aria-pressed={active === id} onClick={() => setActive(id)}>Config {id}</button>)}
      </div>
      {open && (
        <div className="cfg-pop" id="cfg-pop" role="tooltip">
          <b>Two optical systems, A and B</b>
          <p>The playground keeps two complete setups (lens, aperture, wavelength and aberrations) so you can compare them. Every slider and preset edits the highlighted one; switching does not lose the other.</p>
          <ul>
            {(['A', 'B'] as ConfigId[]).map((id) => {
              const s = configSummary(configs[id]);
              return (
                <li key={id} className={active === id ? 'on' : ''}>
                  <span className="cfg-tag">{id}</span>
                  <span><b>{active === id ? 'Editing now' : 'Kept aside'}</b> · {s.optics}<br /><span className="muted">{s.aberrations}</span></span>
                </li>
              );
            })}
          </ul>
          <button className="linkbtn small" onClick={() => { setModule('compare'); setOpen(false); }}>See them side by side in Compare A/B →</button>
        </div>
      )}
    </div>
  );
}
