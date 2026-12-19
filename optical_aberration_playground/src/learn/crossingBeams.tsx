/**
 * "Do light beams interact?" Two coherent Gaussian beams cross in vacuum. Because the wave equation is
 * linear, the total field is the sum of the two, fringes form in the overlap, and each beam leaves the
 * overlap exactly as if the other had never been there. Energy is redistributed between bright and dark
 * fringes, never moved from one beam to the other.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Kind, Segmented, Slider, Tex } from '../ui/controls';
import { LinePlot } from '../viz/LinePlot';
import { AtLevel, Callout, T } from './kit';
import { useLoop } from './games/common';
import {
  fringeSpacing, linspace, makeGrid, photonPhotonCrossSection, polOverlap, powerAcross, powerInA,
  profileAcross, runningAverage, superpositionResidual, type FieldGrid, type Pol, type Setup,
} from './crossingBeamsLogic';

type View = 'total' | 'A' | 'B' | 'totalMinusB';
type Show = 'field' | 'intensity';

// grid in wavelengths: 200×120 cells over 32 λ × 19.2 λ (6.25 cells per wavelength)
const NX = 200, NY = 120, XH = 16, YH = 9.6, CW = 400, CH = 240, W0 = 3;
const COL_A: [number, number, number] = [79, 156, 255], COL_B: [number, number, number] = [255, 154, 60], BG: [number, number, number] = [11, 15, 24];
const deg = (d: number) => (d * Math.PI) / 180;

/** DPR-aware canvas with a fixed logical size; tolerates environments without a 2D context. */
function useCrispCanvas(w: number, h: number) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = w * dpr; c.height = h * dpr;
    c.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }, [w, h]);
  const ctx = () => ref.current?.getContext('2d') ?? null;
  return { ref, ctx };
}

const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Paint one frame of the field (or its time average) into an NX×NY ImageData. */
function paint(img: ImageData, g: FieldGrid, wt: number, o: { gB: number; phi: number; view: View; show: Show; pol: Pol }) {
  const d = img.data, { gB, phi, view, show, pol } = o, perp = pol === 'perpendicular';
  const c = Math.cos(wt), s = Math.sin(wt), cb = Math.cos(wt - phi), sb = Math.sin(wt - phi), cp = Math.cos(phi), sp = Math.sin(phi);
  const ampMax = perp ? 1 : 1 + gB, Imax = (1 + gB) * (1 + gB);
  const put = (k: number, fa: number, fb: number) => {
    // fa, fb ≥ 0: how much of A's and B's color to add to the background
    const q = 4 * k;
    d[q] = Math.min(255, BG[0] + fa * COL_A[0] + fb * COL_B[0]);
    d[q + 1] = Math.min(255, BG[1] + fa * COL_A[1] + fb * COL_B[1]);
    d[q + 2] = Math.min(255, BG[2] + fa * COL_A[2] + fb * COL_B[2]);
    d[q + 3] = 255;
  };
  // signed field → brightness: crests bright, troughs dim, zero = background
  const lum = (v: number) => (v >= 0 ? Math.pow(v, 0.8) : 0.38 * Math.pow(-v, 0.8));
  for (let k = 0; k < NX * NY; k++) {
    const ar = g.aRe[k], ai = g.aIm[k], br = gB * g.bRe[k], bi = gB * g.bIm[k];
    if (show === 'field') {
      const eA = ar * c + ai * s, eB = br * cb + bi * sb; // Re[E e^{−iωt}]
      if (view === 'A') put(k, lum(eA / ampMax), 0);
      else if (view === 'B') put(k, 0, lum(eB / ampMax));
      else if (view === 'totalMinusB') {
        const zTot = perp ? eA : eA + eB, zMinusB = perp ? zTot : zTot - eB; // B is in the plane when perpendicular
        put(k, lum(zMinusB / ampMax), 0);
      } else if (perp) put(k, lum(eA / ampMax), lum(eB / ampMax)); // different directions: colors add, no cancellation
      else {
        const v = lum((eA + eB) / ampMax), wA = ar * ar + ai * ai, wB = br * br + bi * bi, w = wA + wB + 1e-12;
        put(k, (v * wA) / w, (v * wB) / w);
      }
    } else {
      const IA = ar * ar + ai * ai, br2 = br * cp - bi * sp, bi2 = br * sp + bi * cp, IB = br2 * br2 + bi2 * bi2;
      const f = (I: number) => Math.pow(Math.max(0, I) / Imax, 0.6);
      if (view === 'A' || view === 'totalMinusB') put(k, f(IA), 0);
      else if (view === 'B') put(k, 0, f(IB));
      else if (perp) put(k, f(IA), f(IB));
      else {
        const I = (ar + br2) ** 2 + (ai + bi2) ** 2, w = IA + IB + 1e-12, v = f(I);
        put(k, (v * IA) / w, (v * IB) / w);
      }
    }
  }
}

function CrossingCanvas({ setup, view, show, playing }: { setup: Setup; view: View; show: Show; playing: boolean }) {
  const { ref, ctx } = useCrispCanvas(CW, CH);
  const grid = useMemo(() => makeGrid(setup.theta, W0, NX, NY, XH, YH), [setup.theta]);
  const off = useRef<{ c: HTMLCanvasElement; x: CanvasRenderingContext2D; img: ImageData } | null>(null);
  const wt = useRef(0);
  const draw = () => {
    const g2 = ctx(); if (!g2) return;
    if (!off.current) {
      const c = document.createElement('canvas'); c.width = NX; c.height = NY;
      const x = c.getContext('2d'); if (!x) return;
      off.current = { c, x, img: x.createImageData(NX, NY) };
    }
    const o = off.current, gB = setup.bOn ? Math.sqrt(setup.ratioB) : 0;
    paint(o.img, grid, wt.current, { gB, phi: setup.phi, view, show, pol: setup.pol });
    o.x.putImageData(o.img, 0, 0);
    g2.imageSmoothingEnabled = true;
    g2.drawImage(o.c, 0, 0, CW, CH);
    // overlays: beam labels with direction arrows, and the cross-section used by the plot
    const X = (x: number) => ((x + XH) / (2 * XH)) * CW, Y = (y: number) => ((YH - y) / (2 * YH)) * CH;
    const label = (alpha: number, name: string, col: [number, number, number], on: boolean) => {
      const ca = Math.cos(alpha), sa = Math.sin(alpha), sg = alpha < 0 ? 1 : -1; // offset away from the other beam
      const sx = -Math.min(12.5, (YH - 2.6 - 4.6 * ca) / Math.max(1e-6, Math.abs(sa)));
      const ox = -sa * 4.6 * sg, oy = ca * 4.6 * sg;
      const x0 = X(sx * ca + ox), y0 = Y(sx * sa + oy), x1 = X((sx + 3) * ca + ox), y1 = Y((sx + 3) * sa + oy);
      g2.strokeStyle = g2.fillStyle = `rgba(${col.join(',')},${on ? 1 : 0.35})`;
      g2.lineWidth = 2; g2.beginPath(); g2.moveTo(x0, y0); g2.lineTo(x1, y1); g2.stroke();
      const ang = Math.atan2(y1 - y0, x1 - x0);
      g2.beginPath(); g2.moveTo(x1 + 5 * Math.cos(ang), y1 + 5 * Math.sin(ang));
      g2.lineTo(x1 + 5 * Math.cos(ang + 2.4), y1 + 5 * Math.sin(ang + 2.4)); g2.lineTo(x1 + 5 * Math.cos(ang - 2.4), y1 + 5 * Math.sin(ang - 2.4)); g2.fill();
      g2.font = '600 13px system-ui, sans-serif'; g2.fillText(name, x0 - 14, y0 + 5);
    };
    label(-setup.theta / 2, 'A', COL_A, true);
    label(setup.theta / 2, 'B', COL_B, setup.bOn);
    g2.setLineDash([4, 4]); g2.strokeStyle = 'rgba(255,255,255,0.45)'; g2.lineWidth = 1;
    g2.beginPath(); g2.moveTo(X(0), 4); g2.lineTo(X(0), CH - 4); g2.stroke(); g2.setLineDash([]);
    g2.fillStyle = 'rgba(255,255,255,0.7)'; g2.font = '10px system-ui, sans-serif';
    g2.fillText('plot line', X(0) + 4, CH - 8);
    const title = { total: totalTitle(setup.pol), A: 'beam A alone', B: setup.bOn ? 'beam B alone' : 'beam B is off', totalMinusB: 'total − B (= A)' }[view];
    g2.fillText(`${title} · ${show === 'field' ? 'instantaneous field' : 'time-averaged intensity'}`, 6, 13);
  };
  const drawRef = useRef(draw); drawRef.current = draw;
  useEffect(() => { drawRef.current(); });
  useLoop(playing && show === 'field', (dt) => { wt.current = (wt.current + dt * 2 * Math.PI * 0.6) % (2 * Math.PI); drawRef.current(); });
  return <canvas ref={ref} className="cb-canvas" role="img" aria-label="Two light beams, A and B, crossing at an angle; interference fringes appear only where they overlap" />;
}
const totalTitle = (pol: Pol) => (pol === 'parallel' ? 'total field A + B' : 'total field (A out of plane, B in plane)');

export function CrossingBeams() {
  const [thetaDeg, setThetaDeg] = useState(40);
  const [phiDeg, setPhiDeg] = useState(0);
  const [ratioB, setRatioB] = useState(1);
  const [bOn, setBOn] = useState(true);
  const [pol, setPol] = useState<Pol>('parallel');
  const [view, setView] = useState<View>('total');
  const [show, setShow] = useState<Show>('field');
  const [playing, setPlaying] = useState(() => !reducedMotion());
  const theta = deg(thetaDeg), phi = deg(phiDeg);
  const setup: Setup = { theta, w0: W0, phi, ratioB, bOn, pol };
  const Lam = fringeSpacing(1, theta);

  const ys = useMemo(() => linspace(-YH, YH, 801), []);
  const prof = useMemo(() => {
    const p = profileAcross({ theta, w0: W0, phi, ratioB, bOn, pol }, ys);
    const sum = p.IA.map((v, i) => v + p.IB[i]);
    return { ...p, sum, avg: runningAverage(ys, p.I, Lam) };
  }, [theta, phi, ratioB, bOn, pol, ys, Lam]);
  const power = useMemo(() => {
    const p: Setup = { theta, w0: W0, phi, ratioB, bOn, pol };
    return { across: powerAcross(p), before: powerInA(p, -60), after: powerInA(p, 60) };
  }, [theta, phi, ratioB, bOn, pol]);
  const residual = useMemo(() => superpositionResidual(makeGrid(theta, W0, 50, 30, XH, YH), 0.9, Math.sqrt(ratioB), phi), [theta, ratioB, phi]);
  const V = bOn ? ((2 * Math.sqrt(ratioB)) / (1 + ratioB)) * Math.abs(polOverlap(theta, pol)) : 0;
  const ratioErr = Math.abs(power.across.ratio - 1);

  return (
    <div className="demo cb-demo">
      <div className="row tight">
        <button className="btn small" onClick={() => setPlaying(!playing)} disabled={show === 'intensity'}>{playing ? 'Pause' : 'Play'}</button>
        <Segmented small value={show} onChange={setShow} options={[{ value: 'field', label: 'Field E(t)' }, { value: 'intensity', label: 'Time-averaged intensity' }]} />
      </div>
      <div className="row tight">
        <span className="small muted">Show:</span>
        <Segmented small value={view} onChange={setView} options={[
          { value: 'total', label: 'Total field' }, { value: 'A', label: 'A alone' }, { value: 'B', label: 'B alone' },
          { value: 'totalMinusB', label: 'Total − B', title: 'Subtract beam B from the total field: what is left is beam A, everywhere' },
        ]} />
      </div>
      <figure className="fig cb-fig">
        <CrossingCanvas setup={setup} view={view} show={show} playing={playing} />
        <figcaption>
          {view === 'totalMinusB'
            ? <>Subtracting B from the total leaves <b>exactly beam A</b>, before, inside and after the overlap (largest difference on the grid: {residual === 0 ? '0' : residual.toExponential(0)}, rounding error). Compare with "A alone": the pictures are identical. Nothing in A was changed by B.</>
            : show === 'field'
              ? <>Wave crests are bright, troughs dim. {pol === 'parallel' ? <>In the overlap the two fields add: where crests meet crests the field is twice as strong, where crests meet troughs it cancels. Beyond the overlap each beam is again exactly what it was.</> : <>With perpendicular polarizations the fields point in different directions, so they can never cancel: the colors simply add.</>}</>
              : <>Averaged over a period, bright and dark <T id="interference">interference</T> fringes appear only where the beams overlap ({pol === 'parallel' ? `fringe spacing Λ = ${Lam.toFixed(2)} λ` : 'none here: the polarizations are perpendicular'}). Outside it, each beam has its own smooth profile.</>}
          {' '}<span className="fig-kind">Exact sum of two 2D paraxial Gaussian beams (waist 3 λ), {NX}×{NY} grid.</span>
        </figcaption>
      </figure>
      <div className="cols cols-2">
        <Slider label="Crossing angle θ" value={thetaDeg} min={30} max={80} step={1} unit="°" onChange={setThetaDeg} />
        <Slider label="Relative phase of B" value={phiDeg} min={0} max={360} step={5} unit="°" onChange={setPhiDeg} />
        <Slider label="Intensity of B / intensity of A" value={ratioB} min={0.05} max={1} step={0.05} digits={2} onChange={setRatioB} disabled={!bOn} />
        <div className="cb-toggles">
          <label className="ctl toggle"><input type="checkbox" checked={bOn} onChange={(e) => setBOn(e.target.checked)} /> Beam B on</label>
          <div className="row tight"><span className="small muted"><T id="polarization">Polarizations</T>:</span>
            <Segmented small value={pol} onChange={setPol} options={[{ value: 'parallel', label: 'Parallel' }, { value: 'perpendicular', label: 'Perpendicular' }]} />
          </div>
        </div>
      </div>
      <div className="cb-readouts">
        <div><span className="muted">Fringe spacing</span> <Tex>{'\\Lambda=\\dfrac{\\lambda}{2\\sin(\\theta/2)}'}</Tex> = <b>{Lam.toFixed(2)} λ</b> <span className="muted">({(0.532 * Lam).toFixed(2)} µm at 532 nm)</span></div>
        <div><span className="muted">Fringe visibility</span> <b>{V.toFixed(2)}</b> <span className="muted">{!bOn ? '(one beam: no fringes)' : pol === 'perpendicular' ? '(perpendicular polarizations)' : ratioB < 1 ? '(unequal beams: dark fringes are not fully dark)' : ''}</span></div>
      </div>

      <h4>Energy bookkeeping along the plot line</h4>
      <LinePlot
        height={200}
        xLabel="position across the overlap, y (λ)" yLabel="intensity"
        yRange={[0, Math.max(1.2, (1 + Math.sqrt(ratioB)) ** 2 * 1.08)]}
        legend="tr"
        series={[
          { x: ys, y: prof.IA, color: '#4f9cff', width: 1 },
          { x: ys, y: prof.IB, color: '#f0943c', width: 1 },
          { x: ys, y: prof.I, color: '#8a63d2', width: 1.8, label: 'I (what a detector reads)' },
          { x: ys, y: prof.sum, color: '#888', dash: '5 3', width: 1.6, label: 'I₁ + I₂' },
          { x: ys, y: prof.avg, color: '#1a9e77', width: 2, label: 'I averaged over one fringe' },
        ]}
      />
      <p className="small muted">Thin blue and orange: each beam's intensity alone. Bright fringes rise above I₁ + I₂ by exactly as much as dark fringes fall below it, so the fringe average (green) lies on the dashed line.</p>
      <div className="cb-readouts">
        <div><span className="muted">Power through the plot line:</span> <b>{power.across.ratio.toFixed(6)}</b> × (P₁ + P₂) <span className="muted">{ratioErr < 5e-7 ? '(equal to numerical precision)' : `(residual ${ratioErr.toExponential(0)}: the far tails of the two Gaussian beams overlap, before as well as at the crossing)`}</span></div>
        <div><span className="muted">Power of beam A, measured on the total field, 60 λ before the crossing:</span> <b>{power.before.toFixed(5)}</b> · <span className="muted">60 λ after:</span> <b>{power.after.toFixed(5)}</b> <span className="muted">(× its power with B switched off)</span></div>
      </div>

      <AtLevel min="math">
        <p>The time-averaged <T id="intensity">intensity</T> of the sum, for fields with polarization unit vectors <Tex>{'\\hat e_1,\\hat e_2'}</Tex>:</p>
        <div className="eq-box"><Tex block>{'I=\\big\\langle|\\mathbf E_1+\\mathbf E_2|^2\\big\\rangle=I_1+I_2+2\\sqrt{I_1I_2}\\,(\\hat e_1\\!\\cdot\\hat e_2)\\cos\\Delta\\varphi,\\qquad \\Delta\\varphi=(\\mathbf k_1-\\mathbf k_2)\\cdot\\mathbf r+\\varphi'}</Tex></div>
        <p>All the interference is in the cross term. <Tex>{'\\Delta\\varphi'}</Tex> changes by 2π over one fringe spacing Λ = 2π/|k₁ − k₂| = λ/(2 sin(θ/2)), so the cosine averages to zero over a fringe and <Tex>{'\\langle I\\rangle_\\Lambda=I_1+I_2'}</Tex>. The same holds for the energy flow: the <T id="poynting-vector">Poynting vector</T> of the sum is</p>
        <div className="eq-box"><Tex block>{'\\mathbf S=\\tfrac{1}{\\mu_0}(\\mathbf E_1+\\mathbf E_2)\\times(\\mathbf B_1+\\mathbf B_2)=\\mathbf S_1+\\mathbf S_2+\\tfrac{1}{\\mu_0}\\big(\\mathbf E_1\\times\\mathbf B_2+\\mathbf E_2\\times\\mathbf B_1\\big)'}</Tex></div>
        <p>and the energy density <Tex>{'u=\\tfrac{\\varepsilon_0}{2}|\\mathbf E|^2+\\tfrac{1}{2\\mu_0}|\\mathbf B|^2'}</Tex> has the cross term <Tex>{'\\varepsilon_0\\,\\mathbf E_1\\!\\cdot\\mathbf E_2+\\mathbf B_1\\!\\cdot\\mathbf B_2/\\mu_0'}</Tex>. Integrated over a whole cross-section, the cross term of the flux is a sum over pairs of plane-wave components the two beams have in common; beams traveling in different directions share essentially none, so it integrates to zero (for these Gaussian beams the leftover falls off like <Tex>{'e^{-(k w_0 \\sin(\\theta/2))^2/2}'}</Tex>, below 10⁻⁵ at the angles shown). It is also conserved: whatever tiny value it has, it had it before the crossing too. With perpendicular polarizations <Tex>{'\\hat e_1\\cdot\\hat e_2=0'}</Tex>: no fringes at all, at any instant. (For two beams polarized out of the plane, the magnetic fields are at angle θ to each other, so the magnetic-energy fringes have contrast cos θ; detectors respond to the electric field, which is why I is written with E.)</p>
      </AtLevel>
    </div>
  );
}

const STEPS = [
  { title: 'Linearity → superposition', body: <>In vacuum, Maxwell's equations contain E and B only to the first power. So if E₁ solves them and E₂ solves them, E₁ + E₂ does too: the two beams are simply added (<T id="superposition">superposition</T>). Neither term in the sum feels the other.</> },
  { title: 'Interference is a property of the sum, not a change to the parts', body: <>The fringes are a pattern in the total field and its intensity, which contains the cross term 2E₁·E₂. Each beam inside the sum is unchanged; "total − B" returns A exactly, and past the overlap each beam travels on as if the other had never been there.</> },
  { title: 'Energy is redistributed, not exchanged', body: <>Bright fringes hold up to (√I₁ + √I₂)², dark fringes as little as (√I₁ − √I₂)². Averaged over a fringe it is I₁ + I₂, and the power through any cross-section is P₁ + P₂. Energy moves sideways from dark to bright fringes; no energy goes from beam A to beam B.</> },
];

/** The full part: question, demo, three steps, and where light does interact with light. */
export function CrossingBeamsPart() {
  const sigma = photonPhotonCrossSection(2.33);
  const [mant, exp] = sigma.toExponential(0).split('e');
  return (
    <div className="cb-part">
      <h3>Do light beams interact? Crossing beams and interference</h3>
      <p>Two flashlight beams, or two laser beams, can cross and come out the other side unchanged. Yet where coherent beams overlap, bright and dark fringes appear. Does that not mean the beams exchange energy? <T id="maxwell-equations">Maxwell's equations</T> answer no, and the reason is one word: <T id="linearity">linearity</T>. In empty space every field component obeys the wave equation</p>
      <div className="eq-box"><Tex block>{'\\nabla^2\\mathbf E-\\frac{1}{c^2}\\frac{\\partial^2\\mathbf E}{\\partial t^2}=0'}</Tex></div>
      <p>It contains E only to the first power, so the sum of two solutions is a solution. Two beams that cross are just the sum of the two beams.</p>
      <CrossingBeams />
      <div className="cb-steps">
        {STEPS.map((s, i) => (
          <div key={s.title} className="cb-step">
            <div className="cb-step-head"><span className="mx-num">{i + 1}</span><b>{s.title}</b></div>
            <div className="small">{s.body}</div>
          </div>
        ))}
      </div>
      <Callout kind="misconception" title={<>Common misconception: “dark fringes destroy light”</>}>
        A dark fringe is not light that disappeared, and a bright fringe is not light one beam gave to the other. The total energy in the overlap is exactly the energy the two beams bring in; interference only decides where in the overlap it goes. Turn the relative phase: the fringes slide sideways, and the power through the cross-section stays P₁ + P₂.
      </Callout>
      <p><b>Seeing the fringes takes a detector.</b> The fringes exist in the overlap region whether or not anything is there: they are a pattern in the field's intensity. To see them, a screen, camera or eye has to be placed in the overlap, because a detector absorbs energy and responds to |E₁ + E₂|² averaged over its response time. The fringes also need the beams to be mutually coherent (<T id="coherence">coherence</T>): with two independent lamps the relative phase wanders much faster than any detector, the cosine averages away, and the detector reads I₁ + I₂. Outside the overlap no measurement can tell that the beams ever met.</p>
      <h4>Where light does interact with light</h4>
      <ul className="cb-list">
        <li><b>In matter with a nonlinear response.</b> When the polarization of a material is no longer proportional to the field, P = ε₀(χ⁽¹⁾E + χ⁽²⁾E² + χ⁽³⁾E³ + …), the squared and cubed terms mix the beams: one beam changes the refractive index seen by the other (Kerr effect and cross-phase modulation, χ⁽³⁾), beams combine into new frequencies (sum-frequency generation, χ⁽²⁾; four-wave mixing, χ⁽³⁾), and energy can be transferred from one beam to another (parametric amplification). The material is the go-between; see <T id="nonlinear-optics">nonlinear optics</T> below.</li>
        <li><b>In vacuum, only through quantum electrodynamics.</b> A photon can briefly turn into a virtual electron–positron pair that another photon scatters from (light-by-light scattering, Euler–Heisenberg). For visible photons (ħω ≈ 2.3 eV) the cross section is about {mant}×10<sup>{Number(exp)}</sup> m², roughly 10³⁸ times smaller than for a photon scattering off a free electron, and it scales as ω⁶. It has never been observed with optical beams, only with very high-energy photons, in heavy-ion collisions at the LHC (ATLAS: evidence in 2017, observation in 2019).</li>
      </ul>
      <AtLevel min="math">
        <p>Low-energy limit of the QED light-by-light cross section (unpolarized photons of energy ħω ≪ m<sub>e</sub>c² in the center-of-momentum frame):</p>
        <div className="eq-box"><Tex block>{'\\sigma_{\\gamma\\gamma}=\\frac{973}{10125\\,\\pi}\\,\\alpha^2 r_e^2\\left(\\frac{\\hbar\\omega}{m_ec^2}\\right)^{6}'}</Tex></div>
        <p>with α ≈ 1/137 and r<sub>e</sub> = 2.82 fm. It is the vacuum's own, tiny nonlinearity: the Euler–Heisenberg Lagrangian adds terms quartic in the fields, which matter only near the critical field m<sub>e</sub>²c³/(eħ) ≈ 1.3 × 10¹⁸ V/m.</p>
      </AtLevel>
      <p className="note">Simulation <Kind k="exact" /> for the sum of two paraxial beams; the energy integrals are <Kind k="numerical" /></p>
    </div>
  );
}
