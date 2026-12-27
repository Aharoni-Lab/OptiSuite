/**
 * Chapter: Zernike polynomials from first principles.
 */
import { Try } from '../walks/tries';
import { BalanceWalk, OverlapWalk } from '../walks/aberrations';
import { useMemo, useState } from 'react';
import { Slider, Segmented, Tex, Kind, Select, useAnimation } from '../../ui/controls';
import { LinePlot } from '../../viz/LinePlot';
import { BarChart } from '../../viz/BarChart';
import { Surface3D } from '../../viz/Surface3D';
import { AtLevel, Callout, ExploreButton, LessonBlock, MoreAt, References, REFS, Stepper, T } from '../kit';
import { PolarPupilFig } from '../figures';
import { MiniMap, diskGrid, zfun, type PupilFn } from '../maps';
import { numberingOf, validityReason, modesInRow } from '../data';
import { radial, zernike, zernikeName, radialLatex, angularLatex, normLatex, modesUpTo, osaIndex, osaToNM, isValidMode } from '../../engine/zernike';
import { projectZernike, diskStats } from '../../engine/quadrature';
import { fmt } from '../../viz/format';
import { ZernikeGallery } from '../zernikeGallery';

const SHAPES: { title: string; f: PupilFn; xy: string; polar: string; text: string }[] = [
  { title: 'Constant', f: () => 0.5, xy: 'W = c', polar: 'W = c', text: 'A uniform delay of the whole wavefront (piston). It changes nothing in the image: only differences in path matter.' },
  { title: 'Tilted plane', f: (r, t) => r * Math.cos(t), xy: 'W = x', polar: 'W = \\rho\\cos\\theta', text: 'A tilted wavefront sends the whole beam in a slightly different direction: the image moves but stays sharp.' },
  { title: 'Paraboloid', f: (r) => r * r, xy: 'W = x^2 + y^2', polar: 'W = \\rho^2', text: 'Curvature that is the same in every direction: the wave focuses closer or farther away. This is defocus.' },
  { title: 'Saddle', f: (r, t) => r * r * Math.cos(2 * t), xy: 'W = x^2 - y^2', polar: 'W = \\rho^2\\cos 2\\theta', text: 'Curved up along x and down along y: the two directions focus at different distances. This is astigmatism.' },
  { title: 'Cubic', f: (r, t) => r ** 3 * Math.cos(t), xy: 'W = x(x^2 + y^2)', polar: 'W = \\rho^3\\cos\\theta', text: 'Steeper toward the edge on one side than the other: the shape of coma.' },
  { title: 'Quartic', f: (r) => r ** 4, xy: 'W = (x^2 + y^2)^2', polar: 'W = \\rho^4', text: 'Flat in the middle and steep at the edge, the same in every direction: spherical aberration.' },
];

function ShapesStepper() {
  return (
    <Stepper steps={SHAPES.map((s) => s.title)}>
      {(i) => {
        const s = SHAPES[i];
        const g = diskGrid(s.f, 48);
        return (
          <div className="row" style={{ alignItems: 'flex-start' }}>
            <div style={{ flex: '1 1 260px', minWidth: 220 }}><Surface3D data={g} n={48} height={220} zScale={0.4} /></div>
            <div style={{ flex: '1 1 240px' }}>
              <MiniMap f={s.f} deps={[i]} size={120} />
              <div className="eq-box"><Tex>{s.xy}</Tex> &nbsp;⇔&nbsp; <Tex>{s.polar}</Tex></div>
              <p>{s.text}</p>
            </div>
          </div>
        );
      }}
    </Stepper>
  );
}

export function ZernikeBuilder() {
  const [n, setN] = useState(3);
  const [m, setM] = useState(1);
  const [t, setT] = useState(1);
  const [play, setPlay] = useState(false);
  const [view, setView] = useState<'2d' | '3d'>('2d');
  useAnimation(play, 0.4, (dt) => setT((v) => { const nv = v + dt; if (nv >= 1) { setPlay(false); return 1; } return nv; }));
  const valid = isValidMode(n, m);
  const am = Math.abs(m);
  const rs = useMemo(() => Array.from({ length: 101 }, (_, i) => i / 100), []);
  const ths = useMemo(() => Array.from({ length: 181 }, (_, i) => (i / 180) * 2 * Math.PI), []);
  const ang = (th: number) => (m >= 0 ? Math.cos(m * th) : Math.sin(-m * th));
  const sweep = (th: number) => ((th + 2 * Math.PI) % (2 * Math.PI)) <= t * 2 * Math.PI + 1e-9;
  const prod: PupilFn = (r, th) => (sweep(th) ? radial(n, am, r) * ang(th) : NaN);
  const num = numberingOf(n, m);
  return (
    <div className="demo">
      <div className="cols cols-2">
        <Slider label="Radial order n" value={n} min={0} max={8} step={1} onChange={(v) => { setN(v); if (Math.abs(m) > v) setM(v % 2 ? 1 : 0); }} />
        <Slider label="Azimuthal order m" value={m} min={-n} max={n} step={1} onChange={setM} />
      </div>
      {!valid ? <Callout kind="caution" title={`(n, m) = (${n}, ${m}) is not allowed`}>{validityReason(n, m)} Try m = {[...modesInRow(n)].join(', ')}.</Callout> : (
        <>
          <div className="eq-box"><Tex block>{`Z_{${n}}^{${m}}(\\rho,\\theta) = \\underbrace{${normLatex(n, m)}}_{\\text{normalization}}\\;\\underbrace{(${radialLatex(n, am)})}_{R_{${n}}^{${am}}(\\rho)\\ \\text{radial}}\\;\\underbrace{${angularLatex(m)}}_{\\text{angular}}`}</Tex></div>
          <div className="build-row">
            <div className="build-cell"><LinePlot height={150} title="radial part R(ρ)" xLabel="ρ" yLabel="R" series={[{ x: rs, y: rs.map((r) => radial(n, am, r)), label: 'R' }]} yRange={[-1.05, 1.05]} legend="none" /></div>
            <div className="build-op">×</div>
            <div className="build-cell"><LinePlot height={150} title="angular part" xLabel="θ (degrees)" yLabel={m >= 0 ? `cos ${am}θ` : `sin ${am}θ`} series={[{ x: ths.map((x) => (x * 180) / Math.PI), y: ths.map(ang), label: 'ang' }]} vlines={[{ x: t * 360, color: '#d9532c' }]} yRange={[-1.05, 1.05]} legend="none" /></div>
            <div className="build-op">=</div>
            <div className="build-cell">
              {view === '2d' ? <MiniMap f={prod} deps={[n, m, t]} size={150} vmax={1} title={zernikeName(n, m)} />
                : <Surface3D data={diskGrid(zfun(n, m), 48)} n={48} height={170} />}
            </div>
          </div>
          <div className="row tight">
            <button className="btn primary" onClick={() => { setT(0); setPlay(true); }}>▶ Build by sweeping θ</button>
            <Segmented small value={view} onChange={setView} options={[{ value: '2d', label: '2D map' }, { value: '3d', label: '3D surface' }]} />
            {num && <span className="small muted">OSA j = {num.osa} · Noll j = {num.noll} · Fringe j = {num.fringe ?? '—'} · normalization √{Math.round(num.normFactor ** 2)}</span>}
          </div>
          <p className="note">The map is drawn only for angles up to the red line: each angle θ multiplies the whole radial profile R(ρ) by the angular factor at that θ. {n - am > 0 ? `R has ${(n - am) / 2} zero crossing(s) inside the pupil.` : 'R = ρ^|m| has no zero inside the pupil.'} <Kind k="exact" /></p>
        </>
      )}
    </div>
  );
}

function MiniPyramid() {
  const [sel, setSel] = useState<[number, number]>([4, 0]);
  const N = 6;
  return (
    <div className="demo">
      <div className="pyramid">
        {Array.from({ length: N + 1 }, (_, n) => (
          <div key={n} className="pyr-row">
            <span className="pyr-n">n={n}</span>
            {Array.from({ length: 2 * N + 1 }, (_, i) => i - N).map((m) => {
              if (Math.abs(m) > n) return <span key={m} className="pyr-empty" />;
              if (!isValidMode(n, m)) return <span key={m} className="pyr-invalid" title={validityReason(n, m)}>·</span>;
              return (
                <button key={m} className={`pyr-cell ${sel[0] === n && sel[1] === m ? 'sel' : ''}`} onClick={() => setSel([n, m])} title={`Z${n}^${m} ${zernikeName(n, m)}`}>
                  <MiniMap f={zfun(n, m)} n={28} deps={[n, m]} size={34} />
                </button>
              );
            })}
            <span className="pyr-count">{n + 1} modes</span>
          </div>
        ))}
      </div>
      <p className="note">Selected: Z<sub>{sel[0]}</sub><sup>{sel[1]}</sup>, {zernikeName(sel[0], sel[1])}. Each row n holds m = −n, −n+2, …, n, so n + 1 modes. Dots are forbidden combinations (n − |m| odd): hover them for the reason. Columns are the angular frequency |m|; cos (m &gt; 0) and sin (m &lt; 0) are the same pattern rotated by 90°/|m|.</p>
    </div>
  );
}

const OPTS = modesUpTo(4).map(({ n, m }) => ({ value: osaIndex(n, m), label: `Z${n}^${m} · ${zernikeName(n, m)}` }));
function Orthogonality() {
  const [a, setA] = useState(osaIndex(4, 0));
  const [b, setB] = useState(osaIndex(2, 0));
  const A = osaToNM(a), B = osaToNM(b);
  const fa = zfun(A.n, A.m, 'normalized'), fb = zfun(B.n, B.m, 'normalized');
  const overlap = diskStats((r, t) => fa(r, t) * fb(r, t)).mean;
  const monoOverlap = diskStats((r) => r ** 4 * r ** 2).mean - diskStats((r) => r ** 4).mean * diskStats((r) => r ** 2).mean;
  return (
    <div className="demo">
      <div className="cols cols-2">
        <Select label="Mode A" value={a} onChange={setA} options={OPTS} />
        <Select label="Mode B" value={b} onChange={setB} options={OPTS} />
      </div>
      <div className="build-row">
        <div className="build-cell"><MiniMap f={fa} deps={[a]} size={110} title="A" /></div>
        <div className="build-op">×</div>
        <div className="build-cell"><MiniMap f={fb} deps={[b]} size={110} title="B" /></div>
        <div className="build-op">=</div>
        <div className="build-cell"><MiniMap f={(r, t) => fa(r, t) * fb(r, t)} deps={[a, b]} size={110} title="A·B (red adds, blue subtracts)" /></div>
        <div className="build-op">→</div>
        <div className="build-cell overlap-val"><div className="small muted">pupil average of A·B</div><div className="big-num">{fmt(Math.abs(overlap) < 1e-12 ? 0 : overlap, 4)}</div></div>
      </div>
      <p className="note">Two different Zernike modes always average to exactly zero over the disk: the positive and negative regions of their product cancel. A mode with itself averages to 1 (normalized). Compare the plain powers ρ⁴ and ρ², whose (mean-removed) overlap is {fmt(monoOverlap, 3)} ≠ 0: they are not <T id="orthogonality">orthogonal</T>, so their coefficients depend on each other. <Kind k="exact" /> (Gauss quadrature)</p>
    </div>
  );
}

const TARGETS: Record<string, { label: string; f: PupilFn }> = {
  bump: { label: 'off-center bump (e.g. a surface defect)', f: (r, t) => { const x = r * Math.cos(t), y = r * Math.sin(t); return Math.exp(-((x - 0.35) ** 2 + (y - 0.2) ** 2) / 0.12); } },
  mix: { label: 'astigmatism + coma + spherical', f: (r, t) => 0.5 * r * r * Math.cos(2 * t) + 0.3 * r ** 3 * Math.sin(t) + 0.2 * r ** 4 },
  freeform: { label: 'freeform ripple', f: (r, t) => { const x = r * Math.cos(t), y = r * Math.sin(t); return 0.4 * Math.sin(3 * x) * y + 0.2 * Math.cos(2.5 * y); } },
};
export function CoefficientExtraction({ initialTarget = 'mix' }: { initialTarget?: string }) {
  const [target, setTarget] = useState(initialTarget);
  const [K, setK] = useState(15);
  const f = TARGETS[target].f;
  const nMax = 8;
  const coeffs = useMemo(() => projectZernike(f, nMax, 'normalized'), [f]);
  const modes = modesUpTo(nMax);
  const rec: PupilFn = (r, t) => { let s = 0; for (let j = 0; j < K; j++) { const { n, m } = modes[j]; s += coeffs[j] * zernike(n, m, r, t, 'normalized'); } return s; };
  const resid = useMemo(() => Array.from({ length: modes.length }, (_, k) => {
    let tail = 0; for (let j = k + 1; j < coeffs.length; j++) tail += coeffs[j] ** 2;
    const total = diskStats(f).rms ** 2 + diskStats(f).mean ** 2;
    let head = 0; for (let j = 0; j <= k; j++) head += coeffs[j] ** 2;
    return Math.sqrt(Math.max(0, total - head));
  }), [coeffs, f, modes.length]);
  return (
    <div className="demo">
      <div className="cols cols-2">
        <Select label="Wavefront to analyze" value={target} onChange={setTarget} options={Object.entries(TARGETS).map(([v, o]) => ({ value: v, label: o.label }))} />
        <Slider label="Terms used in the reconstruction (OSA order)" value={K} min={1} max={modes.length} step={1} onChange={setK} />
      </div>
      <div className="build-row">
        <div className="build-cell"><MiniMap f={f} deps={[target]} size={120} title="wavefront" /></div>
        <div className="build-cell"><MiniMap f={rec} deps={[target, K]} size={120} title={`sum of first ${K} terms`} /></div>
        <div className="build-cell"><MiniMap f={(r, t) => f(r, t) - rec(r, t)} deps={[target, K]} size={120} title="residual" /></div>
      </div>
      <BarChart bars={Array.from(coeffs).slice(0, 30).map((c, j) => ({ label: String(j), value: c, color: j < K ? 'var(--accent)' : 'var(--border)', title: `j=${j} ${zernikeName(osaToNM(j).n, osaToNM(j).m)}: ${fmt(c)}` }))} yLabel="coefficient (RMS units)" height={150} />
      <LinePlot height={140} xLabel="number of terms" yLabel="residual RMS" series={[{ x: resid.map((_, i) => i + 1), y: resid, label: 'residual' }]} vlines={[{ x: K, color: '#d9532c' }]} logY legend="none" />
      <p className="note">Each coefficient is the overlap of the wavefront with one mode: c<sub>j</sub> = ⟨W, Z<sub>j</sub>⟩. Because the modes are <T id="orthogonality">orthogonal</T>, adding a term never changes the coefficients already found, and the residual RMS falls monotonically. Smooth wavefronts need few terms; sharp features need many. <Kind k="exact" /> (projection by quadrature, up to n = {nMax})</p>
    </div>
  );
}

function ConventionTable() {
  const rows = modesUpTo(4);
  return (
    <table className="data">
      <thead><tr><th>(n, m)</th><th>name</th><th>OSA/ANSI j</th><th>Noll j</th><th>Fringe j</th><th>normalization N</th></tr></thead>
      <tbody>{rows.map(({ n, m }) => { const x = numberingOf(n, m)!; return <tr key={`${n},${m}`}><td>({n}, {m})</td><td>{x.name}</td><td>{x.osa}</td><td>{x.noll}</td><td>{x.fringe ?? '—'}</td><td>{fmt(x.normFactor, 4)}</td></tr>; })}</tbody>
    </table>
  );
}

export default function ZernikeChapter() {
  return (
    <>
      <LessonBlock title="Start with simple shapes" kind="exact" id="shapes">
        <p>Any smooth wavefront over the pupil can be built from simple surfaces. In polar pupil coordinates (ρ, θ) they become a power of ρ times a cosine or sine of a multiple of θ.</p>
        <PolarPupilFig />
        <ShapesStepper />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\begin{gathered}x=\\rho\\cos\\theta,\\ y=\\rho\\sin\\theta:\\qquad \\rho^2=x^2+y^2,\\\\ \\rho^2\\cos2\\theta=x^2-y^2,\\\\ \\rho^2\\sin2\\theta=2xy,\\\\ \\rho^3\\cos\\theta=x(x^2+y^2)\\end{gathered}"}</Tex></div>
          <p>Every polar shape ρ<sup>n</sup>cos mθ is an ordinary polynomial in x and y, provided n − m is even and non-negative, which is exactly the rule of the Zernike pyramid.</p>
        </AtLevel>
      </LessonBlock>
      <LessonBlock title="Building a Zernike polynomial: radial × angular" kind="exact" id="build">
        <p><T id="zernike">Zernike polynomials</T> are these shapes rearranged so that each one is <T id="orthogonality">orthogonal</T> to all the others over the unit disk. Each is a radial polynomial R(ρ) of order n times an angular function of order m.</p>
        <ZernikeBuilder />
        <BalanceWalk />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{'\\begin{gathered}Z_n^m = N_n^m R_n^{|m|}(\\rho)\\begin{cases}\\cos m\\theta & m\\ge0\\\\ \\sin|m|\\theta & m<0\\end{cases},\\\\ R_n^{|m|}(\\rho)=\\sum_{s=0}^{(n-|m|)/2}\\frac{(-1)^s(n-s)!}{s!\\,(\\frac{n+|m|}2-s)!\\,(\\frac{n-|m|}2-s)!}\\rho^{n-2s},\\\\ N_n^m=\\sqrt{\\frac{2(n+1)}{1+\\delta_{m0}}}\\end{gathered}'}</Tex></div>
          <p>R<sub>n</sub><sup>|m|</sup>(1) = 1, so the unnormalized polynomial equals ±1 at the edge; N<sub>n</sub><sup>m</sup> makes the pupil-averaged square equal to 1, so a normalized coefficient is directly the RMS of that term.</p>
        </AtLevel>
        <MoreAt level="math" what="the general formula" />
      </LessonBlock>
      <LessonBlock title="What each aberration does to the image" kind="numerical" id="zernike-gallery">
        <p>A Zernike mode is a shape of the wavefront. What you actually see is its effect on the focused spot. For every mode up to n = 4, here is the wavefront, where the rays land (each ray is deflected by the local slope of the wavefront), and the diffraction image of a point (<T id="psf">PSF</T>), all with the same RMS error and on the same scale. Increase the amount and compare.</p>
        <Try id="zernike-gallery" />
        <ZernikeGallery />
        <Callout kind="key">Same RMS, same Strehl, different blur: at small amounts the peak of the PSF depends only on the RMS (Maréchal), but the shape of the blur is the signature of the mode: a line for astigmatism, a comet for coma, a three- or four-pointed star for trefoil and quadrafoil, rings and a halo for spherical aberration.</Callout>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{'\\begin{gathered}\\text{PSF}(u,v)\\propto\\Big|\\mathcal F\\big\\{P(\\rho,\\theta)\\,e^{\\,i2\\pi c\\,Z_n^m(\\rho,\\theta)}\\big\\}\\Big|^2,\\\\ \\boldsymbol\\varepsilon=-\\frac{1}{NA\'}\\nabla_{\\!\\rho}W,\\qquad S\\approx e^{-(2\\pi c)^2}\\end{gathered}'}</Tex></div>
          <p>c is the normalized coefficient in waves, which equals the RMS of that mode. The ray view is the geometric limit of the PSF: it is accurate when the aberration is many waves, and misleading below about a quarter wave, where all rays fall inside the Airy disk but the PSF still changes.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Which modes a system shows depends on its symmetry. A centered lens on axis has only m = 0 terms (defocus, spherical); off axis, the field direction breaks the symmetry and adds m = ±1 (coma, tilt) and m = ±2 (astigmatism). Trefoil and quadrafoil (|m| = 3, 4) have no Seidel counterpart: they come from mounting stress, gravity, or manufacturing, and from the eye's optics. In adaptive optics, modes are usually corrected in this order of n, because atmospheric and tissue aberrations fall off with n.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Why the pyramid has its shape" kind="exact" id="pyramid">
        <p>Each row holds the shapes with the same highest power n of ρ. Moving sideways changes m, how often the pattern repeats around the pupil. The rows get longer because a higher power leaves room for more repeats, and every second place is empty because n and m must be both even or both odd.</p>
        <MiniPyramid />
        <AtLevel min="math">
          <p>Allowed modes: n ≥ 0, |m| ≤ n, n − |m| even. Row n has n + 1 modes, so all orders up to n hold (n + 1)(n + 2)/2 polynomials: 15 up to n = 4, 28 up to n = 6, 66 up to n = 10. The OSA index is j = (n(n + 2) + m)/2.</p>
        </AtLevel>
      </LessonBlock>
      <LessonBlock title="Orthogonality, seen as an overlap" kind="exact" id="orthogonality">
        <p>Zernike modes are chosen so that no mode contains any part of another. The lesson shows what that means with pictures; the lab after it lets you try any pair.</p>
        <OverlapWalk />
        <Orthogonality />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\frac1\\pi\\int_0^{2\\pi}\\!\\!\\int_0^1 Z_j(\\rho,\\theta)\\,Z_k(\\rho,\\theta)\\,\\rho\\,d\\rho\\,d\\theta=\\delta_{jk}"}</Tex></div>
          <p>The factor ρ is the area element of the disk: orthogonality is with respect to area, not radius, which is why the radial polynomials are not simply Legendre polynomials in ρ.</p>
        </AtLevel>
      </LessonBlock>
      <LessonBlock title="Finding the coefficients of any wavefront" kind="exact" id="coefficients">
        <p>Given a measured wavefront, how much of each mode is in it? Multiply the wavefront by the mode, average over the pupil, and read off the coefficient. Do this for every mode, add the pieces back together, and the original wavefront returns.</p>
        <Try id="coefficients" />
        <CoefficientExtraction />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"c_j=\\frac1\\pi\\iint W\\,Z_j\\,\\rho\\,d\\rho\\,d\\theta,\\qquad \\sigma_W^2=\\sum_{j\\ge1}c_j^2,\\qquad \\text{PV}\\ne\\text{RMS}"}</Tex></div>
          <p>Because the basis is orthonormal, each coefficient is just an overlap integral, and the RMS of the wavefront (piston excluded) is the root-sum-square of the coefficients.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Measured wavefronts are sampled at discrete points (a Shack–Hartmann grid, an interferogram), so in practice the coefficients come from a least-squares fit, not the integral. On a sampled grid the polynomials are only approximately orthogonal: high-order content not in the fit aliases into the fitted terms, and coefficients change when more terms are added. For annular, elliptical or vignetted pupils, orthonormal polynomials are rebuilt by Gram–Schmidt over the actual pupil (Mahajan).</p>
        </AtLevel>
        <Callout kind="note">Standard Zernike polynomials are defined on a uniformly illuminated circular disk. On an annulus, a rectangle or with Gaussian illumination they lose orthogonality (see Pupil shapes).</Callout>
      </LessonBlock>
      <LessonBlock title="Normalization and numbering conventions" kind="exact" id="conventions">
        <p>The same polynomial can carry three different index numbers, and two different coefficient values depending on <T id="normalization">normalization</T>. Software packages differ; always check which convention a coefficient list uses.</p>
        <ConventionTable />
        <AtLevel min="advanced">
          <p>This application uses OSA/ANSI ordering and normalization (Thibos et al. 2002), θ counter-clockwise from +x. Noll's convention uses the same normalization but a different order and assigns cos terms to even j. Fringe (Arizona) polynomials are unnormalized and ordered by (n + |m|)/2; Zemax "Standard" coefficients are Noll-normalized. Converting: c<sub>unnormalized</sub> = N<sub>n</sub><sup>m</sup> · c<sub>normalized</sub>.</p>
          <References items={[REFS.born, REFS.noll, REFS.ansi, REFS.thibos, REFS.mahajan, REFS.mahajanAnnular]} />
        </AtLevel>
      </LessonBlock>
      <ExploreButton module="zernike" label="Open the full Zernike pyramid" preset={(A) => { A.zernike[osaIndex(3, 1)] = 0.1 * A.wavelength; }} />
    </>
  );
}
