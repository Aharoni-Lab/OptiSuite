/**
 * Chapter: Specifying an imaging system: field of view, working distance, magnification,
 * depth of field, exposure, sensor formats, telephoto and macro lenses.
 */
import { Try } from '../walks/tries';
import { DepthWalk } from '../walks/pupils';
import { chNum } from '.';
import { Tex } from '../../ui/controls';
import { AtLevel, Callout, ChapterRef, ExploreButton, LessonBlock, MoreAt, References, REFS, T } from '../kit';
import { FovLab, SpecTable } from '../specs';
import { DofFig, DofLab } from '../dof';
import { ExposureLab } from '../exposure';
import { CropDemo, LensTypesTable, MacroDemo, PerspectiveDemo, SensorFormats, TelephotoFig } from '../camera';
import { FovFocalFig, WorkingDistanceFig } from '../figures2';

export default function SpecsChapter() {
  return (
    <>
      <p>The earlier chapters asked how sharp an image can be. This one asks the practical questions that come first when you choose or buy optics: how much of the object will I see, how far away can the lens be, how deep is the sharp zone, and how bright is the picture? Almost all of it follows from three numbers, the focal length, the f-number (or NA) and the sensor size, through the thin-lens equation.</p>

      <LessonBlock title="Field of view: what the focal length and the sensor decide" kind="exact" id="fov">
        <p>The <T id="field-of-view">field of view</T> is the part of the world that lands on the sensor. The sensor sits about one focal length behind the lens, so it subtends an angle of about sensor size ÷ f. A longer focal length therefore sees a narrower angle and magnifies more. Change the lens, the distance and the sensor below; the right-hand view shows how much of the object fills the frame, with something familiar for scale.</p>
        <FovFocalFig />
        <Try id="fov" />
        <FovLab />
        <Callout kind="key" title="Does a longer focal length mean a smaller field of view and a longer working distance?">Smaller field: yes, if the sensor and the distance stay the same (the angle goes as 1/f). Longer working distance: only if you keep the same magnification. For the same framing, a lens of twice the focal length must stand twice as far away. That is why a 100 mm macro lens leaves more room in front of an insect than a 50 mm one at the same 1:1 magnification, and why long-working-distance objectives have long focal lengths or large front optics.</Callout>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\begin{gathered}\\text{AOV}=2\\arctan\\frac{d}{2v},\\quad v=f(1+m)\\ \\ (v=f\\text{ at infinity}),\\qquad m=\\frac{f}{s-f},\\\\ \\text{FOV at the object}=\\frac{d}{m}=d\\,\\frac{s-f}{f}\\ \\approx\\ d\\,\\frac{s}{f}\\quad(s\\gg f)\\end{gathered}"}</Tex></div>
          <p>d is the sensor width (or height, or diagonal), s the object distance and v the lens-to-sensor distance, both measured from the principal planes. At a fixed distance FOV ∝ 1/f; at a fixed magnification s = f(1 + 1/m) ∝ f.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Real lenses are not thin: s and v are measured from the front and rear principal planes, which can be far from the glass (Chapter {chNum('apertures')}, "which f"). Lenses that breathe (change focal length while focusing, common in internal-focus designs) show a different field of view at close distances than the thin-lens formula with the infinity focal length predicts. Wide-angle lenses with barrel distortion cover a larger angle than 2 arctan(d/2f), and fisheye lenses follow r = fθ instead of r = f tan θ.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Working distance is not the focal length" kind="illustrative" id="working-distance">
        <p>The <T id="working-distance">working distance</T> (WD) is the free space between the object and the front of the optics. It is set by the mechanical design, not only by the focal length: a microscope objective hides a short focal length deep inside a long barrel, so its working distance can be much smaller than f; a retrofocus camera lens does the opposite.</p>
        <WorkingDistanceFig />
        <table className="calc-table">
          <thead><tr><th>Quantity</th><th>From</th><th>To</th><th>Typical example</th></tr></thead>
          <tbody>
            <tr><td>Focal length f (EFL)</td><td>rear principal plane</td><td>focus</td><td>20× objective: 10 mm (with a 200 mm tube lens)</td></tr>
            <tr><td>Working distance</td><td>front glass</td><td>object (or coverslip)</td><td>20×/0.5: 2.1 mm; 4×/0.13: 17 mm; 60×/1.4 oil: 0.13 mm</td></tr>
            <tr><td>Object distance s</td><td>front principal plane</td><td>object</td><td>used in 1/s + 1/v = 1/f</td></tr>
            <tr><td>Focus distance</td><td>sensor plane</td><td>object</td><td>the number on a camera's focus ring</td></tr>
            <tr><td>Parfocal distance</td><td>objective shoulder</td><td>object</td><td>45 mm (most brands; 60 mm for some), so objectives stay in focus when swapped</td></tr>
          </tbody>
        </table>
        <AtLevel min="math">
          <p>For a fixed magnification m, the object distance is s = f(1 + 1/m). At high magnification (m ≫ 1, a microscope) s ≈ f, so the working distance is at most about f minus the depth of the front optics. A large NA needs the front lens to collect a wide cone: its radius is at least WD · tan(arcsin(NA/n)), so high NA and long working distance together mean a large, expensive front lens.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Long-working-distance (LWD) objectives use a negative front group or a retrofocus-like layout to push the focus away from the glass; water-dipping objectives for two-photon imaging reach 2–3 mm at NA 1.0–1.1 with front lenses over 10 mm across. In machine vision, the lens's minimum object distance (MOD) and its WD at the required field are the first numbers to check, before resolution.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Magnification, NA, f-number, field and resolution: one table" kind="exact" id="spec-table">
        <p>These quantities are tied together, so you cannot choose them freely. For a microscope objective on a camera: the field is the sensor size ÷ M; the resolution is 0.61λ/NA; the image-side cone has a working f-number M/(2NA); the pixel at the sample is the camera pixel ÷ M; the depth of field goes as 1/NA². The table computes them for common objectives; set your own in the last row.</p>
        <Try id="spec-table" />
        <SpecTable />
        <p className="note">M here is the lateral magnification. Distances along the axis scale by M², not M (a 40× objective maps 1 µm of sample depth to 1.6 mm at the camera); the kinds of magnification and when to use each are in <ChapterRef id="apertures" />.</p>
        <Callout kind="key" title="Reading the table">Moving down the table, magnification buys a smaller field and smaller pixels at the sample; NA buys resolution and brightness but costs depth of field and working distance. The image-side f-number M/(2NA) links the two worlds: it is what the camera sees, and it sets which pixel size samples the image correctly (Chapter {chNum('sensors')}). A 60×/1.4 objective presents an f/21 cone to the camera.</Callout>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\begin{gathered}\\text{FOV}=\\frac{d_{\\text{sensor}}}{M},\\qquad r=\\frac{0.61\\lambda}{NA},\\qquad N_w=\\frac{1}{2NA'}=\\frac{M}{2NA},\\\\ \\text{DoF}=\\frac{\\lambda n}{NA^2}+\\frac{n\\,e}{M\\,NA},\\qquad \\text{brightness (epi)}\\propto\\frac{NA^4}{M^2}\\end{gathered}"}</Tex></div>
          <p>The image-side NA′ is NA/M (sine condition), which is why the working f-number is M/(2NA). The same relations hold for a camera lens with M = m and NA = 1/(2N(1 + 1/m)) on the object side.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>The étendue (Lagrange invariant, Chapter {chNum('apertures')}) is the deeper reason: field × NA is conserved through the system, so a camera with a fixed sensor size and pixel count can trade field for NA only through the magnification. The number of resolvable points across the field, the space-bandwidth product, is ≈ (FOV/r)² ∝ (d·NA/(M λ))²; it is largest for low-magnification, high-NA objectives (a 10×/0.5 or 25×/1.05), which is why those are popular for large-field imaging.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Depth of field and depth of focus" kind="exact" id="dof">
        <p>Two terms that are often swapped. The <T id="depth-of-field">depth of field</T> is on the <b>object</b> side: the range of object distances that look sharp at once. The <T id="depth-of-focus">depth of focus</T> is on the <b>image</b> side: how far the sensor (or film, or retina) can move before the image of one object looks blurred. Both are set by the cone of light, so by the aperture.</p>
        <DepthWalk />
        <DofFig />
        <DofLab />
        <Callout kind="misconception" title="A smaller aperture is always sharper because the depth of field is larger">It is sharper over a deeper range, up to a point. Stopping down narrows the cone, so the defocus blur shrinks as 1/N, but diffraction grows as N. Past the f-number where the Airy spot reaches the circle of confusion (the warning in the camera tab), everything, including the focused plane, gets softer. In a microscope the same trade-off is unavoidable: halving the resolvable distance (twice the NA) cuts the depth of field to a quarter.</Callout>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\begin{gathered}H=\\frac{f^2}{Nc}+f,\\qquad s_{\\text{near}}=\\frac{s(H-f)}{H+s-2f},\\qquad s_{\\text{far}}=\\frac{s(H-f)}{H-s},\\\\ \\text{DoF}\\approx\\frac{2Nc\\,s^2}{f^2}\\ (s\\ll H),\\qquad \\text{depth of focus}=\\pm N_w c,\\qquad \\text{DoF}_{\\text{object}}=\\frac{\\text{depth of focus}}{m^2}\\end{gathered}"}</Tex></div>
          <p>c is the acceptable blur on the sensor (by convention the diagonal ÷ 1500 for a print viewed at a normal distance, or one or two pixels for pixel-level sharpness). Focusing at the hyperfocal distance H makes everything from H/2 to infinity acceptably sharp. Longitudinal magnification is m², which is why a small depth of focus at the sensor becomes a much larger depth of field at a distant object, and a tiny one at a close object.</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>"Depth of field" is a threshold on a continuous blur, so it depends on c, the viewing conditions and the subject; the blur curve in the camera tab is the real physics. For diffraction-limited systems the wave-optics depth of focus is ±λ/(2NA′²) (the quarter-wave criterion, Rayleigh), giving the λn/NA² term of the microscope formula; the extended depth of field of light-sheet, Bessel-beam and wavefront-coding systems trades NA in one direction or contrast for depth.</p>
        </AtLevel>
        <MoreAt level="math" what="the depth-of-field formulas" />
      </LessonBlock>

      <LessonBlock title="Aperture, exposure time, ISO and brightness" kind="illustrative" id="exposure">
        <p>The <T id="f-number">f-number</T> N = f/D sets how much light reaches each square millimeter of the sensor: the aperture area grows as D² and the image area as f², so the irradiance goes as (D/f)² = 1/N². That is why every lens at f/4 gives the same exposure, whatever its focal length. The <T id="exposure">exposure</T> is that irradiance times the exposure time. ISO does not add light; it only sets how strongly the collected signal is amplified.</p>
        <Try id="exposure" />
        <ExposureLab />
        <table className="calc-table">
          <thead><tr><th>Setting</th><th>One stop more light</th><th>Side effect</th></tr></thead>
          <tbody>
            <tr><td>Aperture (f-number)</td><td>N ÷ √2 (f/4 → f/2.8): D × √2, area × 2</td><td>shallower depth of field; aberrations grow</td></tr>
            <tr><td>Exposure time</td><td>t × 2</td><td>more motion blur and camera shake</td></tr>
            <tr><td>ISO (gain)</td><td>× 2</td><td>no extra photons: relatively more noise, less dynamic range</td></tr>
            <tr><td>Light source / illumination</td><td>× 2</td><td>photobleaching and heating in microscopy</td></tr>
          </tbody>
        </table>
        <Callout kind="key" title="The full-stop sequence">f/1, 1.4, 2, 2.8, 4, 5.6, 8, 11, 16, 22: each number is √2 times the last, so each step halves the aperture area and the light. A 50 mm lens at f/2 has a 25 mm entrance pupil; at f/8, 6.25 mm.</Callout>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"E_{\\text{image}}=\\frac{\\pi L\\,T}{4N_w^2}\\cos^4\\theta,\\qquad H=E\\,t,\\qquad \\text{EV}=\\log_2\\frac{N^2}{t},\\qquad \\text{photons per pixel}\\propto\\frac{L\\,t\\,p^2}{N^2}"}</Tex></div>
          <p>L is the scene radiance, T the lens transmission, θ the field angle (the cos⁴ falloff darkens the corners), p the pixel pitch. Sunny day: EV ≈ 15 at ISO 100, for example f/16 at 1/125 s ("sunny 16"). For a microscope in fluorescence the same reasoning gives brightness ∝ NA⁴/M².</p>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Lens makers also quote T-stops: T = N/√(transmission), which matter for cinema lenses with many elements. The ISO standard (ISO 12232) defines the sensitivity from the exposure that gives a set output level, so ISO on a digital camera is a gain setting plus a processing curve; above a camera's "ISO-invariant" point, raising ISO and brightening later give the same noise. The physical limit is photon shot noise, set only by the photons collected: aperture × time × pixel area × QE.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Sensor formats and the crop factor" kind="exact" id="sensor-format">
        <p>The <T id="sensor-format">sensor format</T> is the size of the sensor's light-sensitive area. A lens projects a circular image; the sensor keeps the rectangle in the middle of it. The <T id="crop-factor">crop factor</T> compares the sensor's diagonal with full frame (36 × 24 mm, 43.3 mm diagonal).</p>
        <SensorFormats />
        <Try id="sensor-format" />
        <CropDemo />
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"k=\\frac{43.27\\ \\text{mm}}{\\text{diagonal}},\\qquad f_{\\text{equiv}}=k\\,f,\\qquad N_{\\text{equiv (DoF, total light)}}=k\\,N"}</Tex></div>
        </AtLevel>
        <AtLevel min="advanced">
          <p>A lens designed for a small format has a small image circle and vignettes heavily on a larger sensor. Speed boosters (focal reducers) do the reverse of a crop: they shrink a full-frame image circle onto a smaller sensor, reducing the focal length and the f-number by the same factor (typically 0.71×, one stop brighter). On microscopes the same idea is the camera adapter magnification (0.5×–1×), chosen so the sensor fills the field number of the objective.</p>
        </AtLevel>
      </LessonBlock>

      <LessonBlock title="Telephoto and wide-angle lenses" kind="exact" id="telephoto">
        <p>A <T id="telephoto">telephoto</T> lens is a long-focus lens built to be shorter than its focal length: a positive front group and a negative rear group move the principal plane P′ out in front of the glass (Chapter {chNum('apertures')} shows the trace).</p>
        <TelephotoFig />
        <LensTypesTable />
      </LessonBlock>

      <LessonBlock title="Perspective comes from where you stand" kind="exact" id="perspective">
        <p>Long lenses are said to "compress" perspective. The perspective actually comes from where the camera stands; the lens only decides how much of the view is kept.</p>
        <Try id="perspective" />
        <PerspectiveDemo />
      </LessonBlock>

      <LessonBlock title="Macro lenses: getting close costs light and depth" kind="exact" id="macro">
        <p>A <T id="macro-lens">macro lens</T> is designed to focus close enough to image small objects at about life size (magnification 1:1, the object the same size on the sensor as in reality) and is corrected for those short distances. Close up, every rule above changes:</p>
        <Try id="macro" />
        <MacroDemo />
        <Callout kind="misconception" title="A macro lens has more depth of field because it is a longer lens">At the same magnification and effective f-number, the depth of field is the same for every focal length: it depends on m and N(1 + m) only. A longer macro lens gives more working distance and a narrower background, not more depth.</Callout>
        <AtLevel min="math">
          <div className="eq-box"><Tex block>{"\\text{telephoto ratio}=\\frac{\\text{length}}{f}<1,\\qquad N_w=N(1+m),\\qquad \\text{DoF}\\approx\\frac{2N_wc}{m^2},\\qquad s=f\\Big(1+\\frac1m\\Big)"}</Tex></div>
        </AtLevel>
        <AtLevel min="advanced">
          <p>Asymmetric lenses have a pupil magnification m<sub>p</sub> ≠ 1, and then N<sub>w</sub> = N(1 + m/m<sub>p</sub>); telephoto macros (m<sub>p</sub> &lt; 1) lose more light than the simple formula says. Macro lenses use floating elements that move differently while focusing to keep spherical aberration and field curvature corrected from infinity to 1:1. Beyond about 2:1, photographers use reversed lenses, extension tubes or microscope objectives on bellows, and focus stacking to overcome the tiny depth of field.</p>
        </AtLevel>
      </LessonBlock>

      <AtLevel min="advanced"><References items={[REFS.smith, REFS.ray, REFS.kingslake, REFS.inoue]} /></AtLevel>
      <ExploreButton module="aperture" label="Open the aperture laboratory" preset={(A) => { A.system.stopPosition = 0; A.field = { hx: 0, hy: 0.8 }; }} />
    </>
  );
}
