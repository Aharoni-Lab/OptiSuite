/**
 * Interactive optical glossary: plain explanation, formal definition, equations, misconceptions,
 * related terms, the Fundamentals chapter and an experiment that opens in the workspace.
 */
import { useState, type ReactNode } from 'react';
import { LinePlot } from '../viz/LinePlot';
import { Slider } from '../ui/controls';
import { airy, mtfDiffractionLimited } from '../engine/fourier';
import { MiniMap, wrapPhase, zfun } from './maps';
import type { Preset } from './kit';
import type { ModuleId } from '../state/store';

export interface GlossaryEntry {
  id: string; term: string; aliases?: string[];
  simple: string; formal: string; eq?: string[];
  misconceptions?: string[]; related: string[];
  chapter?: string;
  experiment?: { label: string; module: ModuleId; preset: Preset };
  viz?: string;
  /** schematic figure(s) from figures.tsx */
  fig?: string | string[];
}

const lam = (A: { wavelength: number }, w: number) => w * A.wavelength;

export const GLOSSARY: GlossaryEntry[] = [
  { id: 'ray-optics', fig: 'model-ray', term: 'Ray optics', aliases: ['geometrical optics', 'geometric optics'], simple: 'Light treated as lines (rays) that travel straight and bend at surfaces. Valid when every detail is much larger than the wavelength.', formal: 'The limit λ → 0 of wave optics: the phase S(r) obeys the eikonal equation |∇S| = n, and rays are the curves normal to the surfaces S = const. Snell’s law holds at interfaces; diffraction and interference are absent.', eq: ['|\\nabla S| = n,\\qquad n_1\\sin\\theta_1 = n_2\\sin\\theta_2'], related: ['ray', 'paraxial', 'wave-optics', 'ray-fan'], chapter: 'wavefronts', misconceptions: ['Ray optics cannot predict the size of a perfect focus: with λ → 0 the focus is a point. The real limit (the Airy pattern) needs wave optics.'] },
  { id: 'wave-optics', fig: 'model-wave', term: 'Wave optics', aliases: ['scalar diffraction theory', 'physical optics'], simple: 'Light treated as a single wave with an amplitude and a phase. Explains interference and diffraction; ignores polarization.', formal: 'A scalar field u(r) obeying the Helmholtz equation ∇²u + k²u = 0, k = 2πn/λ, with propagation by the Rayleigh–Sommerfeld or Fresnel–Kirchhoff integrals. Exact for each Cartesian field component in a homogeneous medium; approximate where polarization couples them (interfaces, high NA).', eq: ['\\nabla^2 u + k^2 u = 0'], related: ['diffraction', 'wavefront', 'fourier-optics', 'electromagnetic-optics', 'ray-optics'], chapter: 'wavefronts' },
  { id: 'fourier-optics', fig: 'model-fourier', term: 'Fourier optics', simple: 'Wave optics at small angles, where a lens acts as a Fourier transformer and imaging becomes filtering of spatial frequencies.', formal: 'Scalar diffraction in the Fresnel (paraxial) and Fraunhofer (far-field) approximations. Free-space propagation is a convolution; the field in the back focal plane of a lens is the Fourier transform of the field in its front focal plane. For incoherent light, image = object ⊗ PSF and its spectrum is multiplied by the OTF.', eq: ['U_f(x) \\propto \\int U(\\xi)\\,e^{-i2\\pi x\\xi/(\\lambda f)}\\,d\\xi'], related: ['psf', 'otf', 'mtf', 'spatial-frequency', 'wave-optics'], chapter: 'imaging', misconceptions: ['Fourier optics is not a separate theory: it is wave optics under the paraxial approximation, which works to NA ≈ 0.5.'] },
  { id: 'electromagnetic-optics', fig: 'model-em', term: 'Electromagnetic optics', aliases: ['vector optics', 'electromagnetic theory of light'], simple: 'Light treated as the electric and magnetic vector fields of Maxwell’s equations. Adds polarization and handles structures about the size of the wavelength.', formal: 'Solutions of Maxwell’s equations in media. Needed when polarization matters: Fresnel reflection, thin films, gratings, waveguides, subwavelength structures, and focusing at NA ≳ 0.7, where the field components mix (Richards–Wolf theory).', eq: ['\\nabla^2\\mathbf E = \\frac{n^2}{c^2}\\,\\frac{\\partial^2\\mathbf E}{\\partial t^2}'], related: ['maxwell-equations', 'polarization', 'wave-optics', 'quantum-optics'] },
  { id: 'quantum-optics', fig: 'model-quantum', term: 'Quantum optics', simple: 'Light treated as photons: energy arrives in discrete packets, one detection at a time, with the classical wave giving the probabilities.', formal: 'The quantized electromagnetic field. Needed for photon statistics (shot noise, antibunching), single-photon and entangled sources, and the internal physics of lasers. For bright light it reduces to classical electromagnetic optics.', eq: ['E = h\\nu = \\frac{hc}{\\lambda}'], related: ['photon', 'electromagnetic-optics'], misconceptions: ['Shot noise in a camera image is a quantum effect, but it does not require quantum optics to compute: classical light detected by photon counting gives Poisson statistics.'] },
  { id: 'maxwell-equations', fig: 'maxwell-loop', term: 'Maxwell’s equations', simple: 'The four laws of electric and magnetic fields. Together they predict waves traveling at the speed of light: light itself.', formal: 'In vacuum: ∇·E = ρ/ε₀ (Gauss), ∇·B = 0, ∇×E = −∂B/∂t (Faraday), ∇×B = μ₀J + μ₀ε₀∂E/∂t (Ampère–Maxwell). Without charges and currents, the last two combine into the wave equation with speed c = 1/√(μ₀ε₀).', eq: ['\\nabla\\cdot\\mathbf E = \\tfrac{\\rho}{\\varepsilon_0},\\quad \\nabla\\cdot\\mathbf B = 0,\\quad \\nabla\\times\\mathbf E = -\\tfrac{\\partial\\mathbf B}{\\partial t},\\quad \\nabla\\times\\mathbf B = \\mu_0\\mathbf J + \\mu_0\\varepsilon_0\\tfrac{\\partial\\mathbf E}{\\partial t}'], related: ['electromagnetic-optics', 'polarization', 'wave-optics'], misconceptions: ['Without Maxwell’s added term μ₀ε₀∂E/∂t there would be no electromagnetic waves at all.'] },
  { id: 'polarization', fig: 'model-em', term: 'Polarization', simple: 'The direction in which the electric field of light oscillates.', formal: 'The orientation (and, for elliptical or circular polarization, the rotation) of the transverse electric field vector. Ignored by scalar wave optics; affects reflection, thin films, birefringence and high-NA focusing.', related: ['electromagnetic-optics', 'maxwell-equations'] },
  { id: 'photon', fig: 'model-quantum', term: 'Photon', simple: 'The smallest packet of light energy, hν. A detector records light as a count of photons.', formal: 'A quantum of the electromagnetic field with energy E = hν and momentum ħk. A pixel receiving N photons on average sees Poisson fluctuations of √N (shot noise).', eq: ['E = h\\nu,\\qquad \\sigma_N = \\sqrt N'], related: ['quantum-optics'] },
  { id: 'ray', fig: 'ray-wavefront', term: 'Ray', simple: 'A line showing the direction in which light energy travels.', formal: 'An orthogonal trajectory of the wavefronts (geometric surfaces of constant phase); in a homogeneous medium a straight line along the local wave vector.', related: ['wavefront', 'opl', 'paraxial'], chapter: 'wavefronts', misconceptions: ['Rays are not physical objects: a beam cannot be narrowed to a single ray, because diffraction spreads it.'] },
  { id: 'wavefront', fig: 'ray-wavefront', term: 'Wavefront', simple: 'A surface on which all the light has the same phase, like a crest of a water wave.', formal: 'A surface of constant optical path length S(r) = const from the source (eikonal). An ideal imaging system produces spherical wavefronts converging to the image point.', related: ['ray', 'opd', 'phase'], chapter: 'wavefronts', viz: 'wavefront', misconceptions: ['A 3D "wavefront error" plot is not the literal shape of the wave: it shows the tiny deviation (OPD) from a sphere, greatly magnified.'] },
  { id: 'opl', term: 'Optical path length (OPL)', simple: 'Distance traveled by light, weighted by the refractive index: how long the light took, expressed as a length.', formal: 'OPL = ∫ n(s) ds along the ray. Equal OPL means equal phase.', eq: ['\\mathrm{OPL} = \\int n\\,ds'], related: ['opd', 'wavefront'], chapter: 'wavefronts' },
  { id: 'opd', fig: 'opd', term: 'Optical path difference (OPD)', aliases: ['wavefront aberration W'], simple: 'How far the real wavefront is ahead of or behind the ideal sphere, at each point of the pupil.', formal: 'W(x, y) = how far, in optical path, the real wavefront leads the reference sphere along the ray through (x, y) (positive = ahead, toward the image); the reference sphere is centered on the ideal image point in the exit pupil.', eq: ['W(\\rho,\\theta)=\\mathrm{OPL}-\\mathrm{OPL}_{\\text{ref}}'], related: ['wavefront-error', 'wavefront', 'exit-pupil', 'rms-wavefront-error'], chapter: 'wavefronts', viz: 'wavefront', experiment: { label: 'See an OPD map', module: 'workspace', preset: (A) => { A.classical.W040 = lam(A, 0.5); } } },
  { id: 'wavefront-error', fig: 'opd', term: 'Wavefront error', simple: 'Another name for the OPD: the departure of the wavefront from perfection.', formal: 'Synonym of the wavefront aberration function W, often reported as RMS or peak-to-valley, in µm or in waves.', related: ['opd', 'rms-wavefront-error'], chapter: 'wavefronts' },
  { id: 'phase', term: 'Phase', simple: 'Where in its oscillation cycle the light wave is; one wavelength of path = one full cycle.', formal: 'φ = 2π·OPL/λ. The pupil function carries the aberration as a phase factor exp(i2πW/λ).', eq: ['\\phi = \\frac{2\\pi}{\\lambda}W'], related: ['opd', 'psf'], chapter: 'wavefronts', viz: 'phase', misconceptions: ['Phase is only defined modulo 2π, but W is not: unwrapping recovers the continuous OPD.'] },
  { id: 'pupil', fig: 'pupils', term: 'Pupil', simple: 'The opening through which a lens "sees", as viewed from the object (entrance) or the image (exit).', formal: 'An image of the aperture stop. The pupil function P = A·exp(i2πW/λ) is defined on the exit pupil in normalized coordinates ρ ∈ [0, 1].', related: ['entrance-pupil', 'exit-pupil', 'aperture-stop'], chapter: 'apertures', viz: 'pupil', misconceptions: ['The pupil is not the lens surface: it is a flat disk in which ray positions are measured.'] },
  { id: 'aperture', fig: 'lens-apertures', term: 'Aperture', simple: 'The size of the opening that admits light, often given as an f-number or NA.', formal: 'Generic term for the limiting diameter of a beam (aperture stop) or the quantities derived from it (EP diameter, f/#, NA).', related: ['aperture-stop', 'na', 'f-number'], chapter: 'apertures' },
  { id: 'aperture-stop', fig: 'pupils', term: 'Aperture stop', simple: 'The physical opening (iris, mount edge) that limits the cone of light from an on-axis point.', formal: 'The element whose image in object space subtends the smallest angle from the axial object point.', related: ['entrance-pupil', 'exit-pupil', 'field-stop'], chapter: 'apertures', experiment: { label: 'Move the stop', module: 'aperture', preset: (A) => { A.system.stopPosition = -15; A.field = { hx: 0, hy: 0.8 }; } } },
  { id: 'entrance-pupil', fig: 'pupils', term: 'Entrance pupil', simple: 'The image of the stop seen from the front of the lens. Its diameter sets the f-number.', formal: 'The image of the aperture stop formed by all elements preceding it.', related: ['exit-pupil', 'aperture-stop', 'f-number'], chapter: 'apertures', misconceptions: ['A larger lens does not enlarge the entrance pupil unless it was the limiting element.'] },
  { id: 'exit-pupil', fig: 'pupils', term: 'Exit pupil', simple: 'The image of the stop seen from the image side. All aberration maps are drawn here.', formal: 'The image of the aperture stop formed by all elements following it; the reference sphere is centered on the image point and passes through its center.', related: ['entrance-pupil', 'opd'], chapter: 'apertures' },
  { id: 'lens-diameter', fig: 'lens-apertures', term: 'Lens diameter', simple: 'The mechanical size of the lens element.', formal: 'Outer diameter of the element, including the part held by the mount.', related: ['clear-aperture', 'aperture-stop'], chapter: 'apertures' },
  { id: 'clear-aperture', fig: 'lens-apertures', term: 'Clear aperture', simple: 'The part of a lens that light can actually pass through.', formal: 'The diameter over which the element is optically usable (inside the mount, within specification).', related: ['lens-diameter', 'vignetting'], chapter: 'apertures' },
  { id: 'vignetting', fig: 'vignetting', term: 'Vignetting', simple: 'Off-axis beams partly cut off by lens rims, darkening the image corners.', formal: 'Reduction of the effective pupil for off-axis field points by apertures other than the stop.', related: ['clear-aperture', 'pupil'], chapter: 'apertures' },
  { id: 'field-stop', fig: 'field', term: 'Field stop', simple: 'The opening that limits how much of the object appears in the image, often the sensor edge.', formal: 'The aperture that limits the chief-ray angle, i.e. the field of view.', related: ['field-of-view', 'aperture-stop'], chapter: 'apertures' },
  { id: 'field-of-view', fig: 'field', term: 'Field of view', simple: 'How much of the scene the system images.', formal: 'The angular (object at ∞) or linear (finite object) extent of the object imaged within the field stop. Normalized field coordinate H runs from 0 (center) to 1 (edge).', related: ['field-stop', 'chief-ray'], chapter: 'apertures' },
  { id: 'marginal-ray', fig: 'chief-marginal', term: 'Marginal ray', simple: 'The ray from the center of the object that just grazes the edge of the stop.', formal: 'Ray from the axial object point through the rim of the aperture stop; its angle in image space defines the NA.', related: ['chief-ray', 'na'], chapter: 'apertures' },
  { id: 'chief-ray', fig: 'chief-marginal', term: 'Chief ray', simple: 'The ray from the edge of the object that passes through the center of the stop.', formal: 'Ray from an off-axis object point through the center of the aperture stop; it locates the pupils and the image height.', related: ['marginal-ray', 'field-of-view'], chapter: 'apertures' },
  { id: 'na', fig: 'na-fnum', term: 'Numerical aperture (NA)', simple: 'How steep the cone of light is. Higher NA means finer detail can be resolved and more light is collected.', formal: 'NA = n sin α, with α the half-angle of the marginal ray and n the refractive index (object or image side). For an aplanatic system the two are related by NA = |m|·NA′.', eq: ["NA' = n'\\sin\\alpha'", "r_{\\text{Airy}} = 0.61\\lambda/NA'"], related: ['f-number', 'airy', 'marginal-ray'], chapter: 'apertures', viz: 'airy', misconceptions: ['A larger lens is not automatically a higher NA: the stop, not the glass, sets the cone.', 'NA ≈ 1/(2N) only for an object at infinity, in air, and for small apertures or aplanatic lenses.'], experiment: { label: 'Change the NA', module: 'aperture', preset: () => {} } },
  { id: 'aplanatic', term: 'Aplanatic lens / sine condition', aliases: ['sine condition', 'Abbe sine condition'], simple: 'A lens corrected so that rays at every pupil height focus with the same magnification; then NA′ = n′D/(2f′) exactly.', formal: 'Abbe sine condition: n sin α / (n′ sin α′) = m for all aperture angles; for an object at infinity the principal surface is a sphere about the focus. A lens free of spherical aberration that satisfies it is also free of coma.', eq: ["NA'_{\\text{aplanatic}} = \\frac{n'D}{2f'}"], related: ['na', 'f-number', 'coma'], chapter: 'apertures' },
  { id: 'ray-fan', fig: 'ray-fan', term: 'Ray fan', aliases: ['ray fan plot', 'tangential fan', 'sagittal fan'], simple: 'A plot of where rays land (their error ε) against where they cross the pupil, along one line through the pupil.', formal: 'ε_y(ρ_y) along the tangential section and ε_x(ρ_x) along the sagittal section, with ε = −∂W/∂ρ / NA′.', related: ['tangential-sagittal', 'aberration-order', 'coma'], chapter: 'seidel' },
  { id: 'tangential-sagittal', fig: 'field-pupil', term: 'Tangential and sagittal', aliases: ['meridional plane', 'sagittal plane'], simple: 'Two perpendicular slices through the beam: the tangential (meridional) one contains the field direction, the sagittal one is perpendicular to it.', formal: 'For an object point at field vector H, the tangential plane contains H and the optical axis; the sagittal plane contains the chief ray and is perpendicular to it. Astigmatism focuses them at different distances.', related: ['astigmatism', 'field-curvature', 'ray-fan'], chapter: 'seidel' },
  { id: 'field-coordinate', fig: ['field-pupil', 'field'], term: 'Field coordinate H', aliases: ['H', 'normalized field', 'field position'], simple: 'Where the object point is in the field of view: H = 0 at the center, H = 1 at the edge. It picks which point of the scene you are looking at.', formal: 'Normalized field vector H⃗ = (object height or field angle) / (its maximum). Aberration terms W_klm H^k ρ^l cos^m θ grow as H^k across the field; θ is measured from the direction of H⃗.', related: ['pupil-coordinates', 'field-of-view', 'chief-ray', 'seidel'], chapter: 'seidel' },
  { id: 'pupil-coordinates', fig: 'field-pupil', term: 'Pupil coordinates (ρ, θ)', aliases: ['ρ', 'rho', 'θ', 'normalized pupil coordinate'], simple: 'Which ray of the beam from one object point: ρ is how far from the center of the pupil it passes (0 center, 1 rim), θ the direction around the pupil.', formal: 'Polar coordinates in the exit pupil normalized to its radius: ρ = r / r_XP ∈ [0, 1]. In the Seidel expansion θ is measured from the field direction (tangential axis); in Zernike maps and exports, from +x.', related: ['field-coordinate', 'pupil', 'tangential-sagittal', 'zernike'], chapter: 'apertures' },
  { id: 'f-number', fig: 'na-fnum', term: 'f-number (f/#)', simple: 'Focal length divided by the entrance pupil diameter. Bigger number = smaller aperture.', formal: 'N = f′/D_EP, defined for an object at infinity.', eq: ['N = f\'/D_{EP}'], related: ['working-f-number', 'na', 'entrance-pupil'], chapter: 'apertures' },
  { id: 'working-f-number', fig: 'conjugates', term: 'Working f-number', simple: 'The f-number the image actually sees, larger than N when the object is close.', formal: 'N_w = 1/(2NA′) ≈ (1 + |m|)N for a thin lens with pupil magnification 1.', eq: ['N_w = \\frac{1}{2NA\'}\\approx(1+|m|)N'], related: ['f-number', 'magnification'], chapter: 'apertures' },
  { id: 'focal-length', fig: 'na-fnum', term: 'Focal length', simple: 'The distance at which a lens focuses parallel light; sets the image scale.', formal: 'f′ = n′/Φ for optical power Φ, measured from the rear principal plane.', related: ['f-number', 'magnification'], chapter: 'apertures' },
  { id: 'magnification', fig: 'conjugates', term: 'Magnification', simple: 'Image size divided by object size.', formal: 'Lateral magnification m = y′/y = −s′/s for a thin lens in air.', related: ['working-f-number', 'working-distance'], chapter: 'apertures' },
  { id: 'working-distance', fig: 'conjugates', term: 'Working distance', simple: 'The free space between the object and the front of the lens.', formal: 'Distance from the object plane to the first mechanical or optical surface of the system.', related: ['magnification'], chapter: 'apertures' },
  { id: 'paraxial', fig: 'paraxial', term: 'Paraxial approximation', simple: 'Treating all angles as small so that sin θ ≈ θ. It predicts perfect imaging.', formal: 'First-order optics: keep only terms linear in ray heights and angles in the ray-transfer equations; aberrations are the higher-order remainder.', eq: ['\\sin\\theta = \\theta - \\tfrac{\\theta^3}{6} + \\tfrac{\\theta^5}{120} - \\dots'], related: ['aberration-order', 'seidel'], chapter: 'orders', viz: 'sin' },
  { id: 'polynomial-degree', term: 'Polynomial degree', simple: 'The highest total power in a polynomial: x²y has degree 3.', formal: 'For a monomial ∏ x_i^{a_i}, the degree is Σ a_i; a polynomial\'s degree is the maximum over its terms.', related: ['aberration-order', 'zernike'], chapter: 'orders' },
  { id: 'aberration-order', fig: 'field-pupil', term: 'Aberration order', simple: 'A label for how fast an aberration grows. Ray "order" and wavefront "degree" differ by one, and neither equals the Zernike order.', formal: 'Classical ray-aberration order = k + l − 1 for W_klm H^k ρ^l cos^m θ, whose wavefront degree is k + l. Zernike radial order n is the pupil degree only.', eq: ['\\text{ray order} = (k+l) - 1', '\\varepsilon \\propto \\partial W/\\partial\\rho'], related: ['seidel', 'zernike', 'polynomial-degree'], chapter: 'orders', misconceptions: ['Third-order Seidel ≠ Zernike n = 3.', 'Higher-order classical terms can contain only low Zernike orders (W331 is cubic in the pupil).'] },
  { id: 'seidel', fig: 'field-pupil', term: 'Seidel aberrations', simple: 'The five classical primary aberrations: spherical, coma, astigmatism, field curvature and distortion.', formal: 'The fourth-degree terms of the Hopkins wavefront expansion of a rotationally symmetric system: W040ρ⁴ + W131Hρ³cosθ + W222H²ρ²cos²θ + W220H²ρ² + W311H³ρcosθ (third-order ray aberrations).', eq: ['W = W_{040}\\rho^4 + W_{131}H\\rho^3\\cos\\theta + W_{222}H^2\\rho^2\\cos^2\\theta + W_{220}H^2\\rho^2 + W_{311}H^3\\rho\\cos\\theta'], related: ['zernike', 'aberration-order', 'spherical-aberration', 'coma', 'astigmatism', 'field-curvature', 'distortion'], chapter: 'seidel', experiment: { label: 'Explore Seidel terms', module: 'seidel', preset: (A) => { A.classical.W131 = lam(A, 0.4); A.field = { hx: 0, hy: 1 }; } } },
  { id: 'zernike', fig: 'polar-pupil', term: 'Zernike polynomials', simple: 'A set of standard wavefront shapes on a circle, each independent of the others, used to describe any wavefront.', formal: 'Z_n^m(ρ,θ) = N R_n^|m|(ρ) cos(mθ) or sin(|m|θ): polynomials orthogonal over the unit disk, with radial order n and azimuthal order m, n − |m| even.', eq: ['Z_n^m = N_n^m R_n^{|m|}(\\rho)\\cos(m\\theta)'], related: ['orthogonality', 'normalization', 'seidel', 'aberration-order'], chapter: 'zernike', viz: 'zernike', misconceptions: ['Zernikes are not tied to spherical lenses: they describe any wavefront over a circular pupil, including from aspheres and freeforms.', 'Different software numbers the same polynomial differently (Noll, OSA, Fringe).'], experiment: { label: 'Open the Zernike pyramid', module: 'zernike', preset: () => {} } },
  { id: 'orthogonality', term: 'Orthogonality', simple: 'Two shapes are orthogonal if, multiplied together and averaged over the pupil, they give zero. Then their amounts can be measured independently.', formal: '⟨Z_i, Z_j⟩ = (1/π)∬_disk Z_i Z_j dA = δ_ij for normalized Zernikes with uniform weighting.', eq: ['\\frac{1}{\\pi}\\iint Z_i Z_j\\,dA = \\delta_{ij}'], related: ['zernike', 'normalization'], chapter: 'zernike', viz: 'orthogonality', misconceptions: ['Orthogonality holds only on the full, uniformly illuminated circle; annular or Gaussian pupils need modified polynomials.'] },
  { id: 'normalization', fig: 'pupil-rescale', term: 'Normalization', simple: 'The choice of scale for each polynomial: either its edge value is 1, or its RMS is 1.', formal: 'Normalized (OSA/Noll): Z = N_n^m R cos, N = √((2−δ_m0)(n+1)), coefficient = RMS contribution. Unnormalized: coefficient = edge value. c_unnorm = N·c_norm.', related: ['zernike', 'rms-wavefront-error'], chapter: 'zernike', misconceptions: ['A coefficient value means nothing without its normalization and pupil size.'] },
  { id: 'spherical-aberration', fig: 'spherical-rays', term: 'Spherical aberration', simple: 'Rays through the edge of the lens focus closer (or farther) than rays through the center.', formal: 'W040ρ⁴; transverse ray error ∝ ρ³. Contains Zernike Z4⁰, Z2⁰ and Z0⁰.', related: ['seidel', 'zernike'], chapter: 'seidel', viz: 'spherical', experiment: { label: 'Add spherical aberration', module: 'workspace', preset: (A) => { A.classical.W040 = lam(A, 0.5); } } },
  { id: 'coma', fig: 'coma', term: 'Coma', simple: 'Off-axis points look like small comets.', formal: 'W131Hρ³cosθ; grows linearly with field; Zernike Z3¹ and tilt.', related: ['seidel', 'astigmatism'], chapter: 'seidel', viz: 'coma', experiment: { label: 'Add coma', module: 'workspace', preset: (A) => { A.classical.W131 = lam(A, 0.6); A.field = { hx: 0, hy: 1 }; } } },
  { id: 'astigmatism', fig: 'astig-foci', term: 'Astigmatism', simple: 'Lines in two perpendicular directions focus at different distances.', formal: 'W222H²ρ²cos²θ; two line foci separated by Δz ∝ W222/NA².', related: ['seidel', 'field-curvature'], chapter: 'seidel', viz: 'astigmatism', experiment: { label: 'Add astigmatism', module: 'workspace', preset: (A) => { A.classical.W222 = lam(A, 0.8); A.field = { hx: 0, hy: 1 }; } } },
  { id: 'field-curvature', fig: 'field-curvature', term: 'Field curvature', simple: 'The sharpest image lies on a curved surface, so the edges and center cannot be sharp at once on a flat sensor.', formal: 'W220H²ρ²: a field-dependent defocus.', related: ['seidel', 'astigmatism'], chapter: 'seidel' },
  { id: 'distortion', term: 'Distortion', simple: 'Straight lines bend (barrel or pincushion), but the image stays sharp.', formal: 'W311H³ρcosθ: a field-dependent tilt that shifts the image point by ∝ H³ without blurring it.', related: ['seidel'], chapter: 'seidel', viz: 'distortion', misconceptions: ['Distortion does not reduce sharpness or Strehl ratio; it only moves image points.'] },
  { id: 'diffraction', fig: 'point-airy', term: 'Diffraction', simple: 'The spreading of light when it passes an edge or aperture, caused by its wave nature.', formal: 'In the Fraunhofer/Debye approximation the focal field is the Fourier transform of the pupil function.', related: ['psf', 'airy', 'na'], chapter: 'imaging' },
  { id: 'airy', fig: ['point-airy', 'rayleigh'], term: 'Airy pattern', simple: 'The image of a point through a perfect circular lens: a bright disk with faint rings.', formal: 'I(v) = [2J₁(v)/v]², v = 2πNA′r/λ; first zero at r = 0.61λ/NA′.', eq: ['I(r)=\\left[\\frac{2J_1(v)}{v}\\right]^2,\\ v=\\frac{2\\pi NA\'}{\\lambda}r'], related: ['psf', 'na', 'diffraction'], chapter: 'imaging', viz: 'airy', misconceptions: ['Zero wavefront error does not give infinitely fine resolution: the Airy disk remains.'] },
  { id: 'psf', fig: 'imaging-chain', term: 'Point spread function (PSF)', simple: 'The image of a single point of light: every image is the object blurred by this shape.', formal: 'Incoherent PSF = |F{P}|², the squared modulus of the Fourier transform of the pupil function, evaluated at λ/NA-scaled coordinates.', eq: ['\\mathrm{PSF}=|\\mathcal F\\{A e^{i2\\pi W/\\lambda}\\}|^2'], related: ['otf', 'mtf', 'strehl', 'airy'], chapter: 'imaging', viz: 'psf', misconceptions: ['Two different wavefronts can give exactly the same PSF (e.g. W and −W for even W).'] },
  { id: 'otf', fig: 'imaging-chain', term: 'Optical transfer function (OTF)', simple: 'How the lens passes each spatial frequency: how much contrast and how much shift.', formal: 'OTF(f) = F{PSF}/F{PSF}(0) = normalized autocorrelation of the pupil function. MTF = |OTF|, PTF = arg OTF.', related: ['mtf', 'psf'], chapter: 'imaging' },
  { id: 'mtf', fig: 'imaging-chain', term: 'Modulation transfer function (MTF)', simple: 'The fraction of contrast that survives imaging, for each level of detail (spatial frequency).', formal: 'MTF(f) = |OTF(f)|; for a perfect circular pupil MTF(ν) = (2/π)[arccos ν − ν√(1−ν²)], ν = f/(2NA′/λ).', eq: ['\\mathrm{MTF}(\\nu)=\\tfrac{2}{\\pi}\\left[\\arccos\\nu-\\nu\\sqrt{1-\\nu^2}\\right]'], related: ['otf', 'spatial-frequency', 'psf'], chapter: 'imaging', viz: 'mtf', misconceptions: ['Resolution is not a single number: two lenses can have crossing MTF curves.'] },
  { id: 'spatial-frequency', term: 'Spatial frequency', simple: 'How fine a pattern is: the number of line pairs per millimeter.', formal: 'Inverse period of a sinusoidal intensity pattern, in cycles/mm; the incoherent cutoff is 2NA′/λ.', related: ['mtf', 'otf'], chapter: 'imaging', viz: 'spatial-frequency' },
  { id: 'strehl', term: 'Strehl ratio', simple: 'The peak brightness of the real PSF divided by that of a perfect lens. 1 = perfect; > 0.8 is "diffraction limited".', formal: 'S = I_peak / I_peak,ideal; for small aberrations S ≈ exp[−(2πσ)²] (Maréchal), σ = RMS wavefront error in waves; reliable for σ ≲ 0.1 λ (S ≳ 0.6).', eq: ['S \\approx e^{-(2\\pi\\sigma)^2}\\ (\\sigma\\text{ in waves})'], related: ['rms-wavefront-error', 'psf'], chapter: 'imaging', viz: 'strehl', misconceptions: ['Equal Strehl or RMS does not mean equal images: low- and high-order errors send light to different places.'] },
  { id: 'rms-wavefront-error', term: 'RMS wavefront error', simple: 'The typical size of the wavefront error over the pupil (root-mean-square, piston removed).', formal: 'σ = √(⟨W²⟩ − ⟨W⟩²) over the pupil; equals √(Σ c_j²) of normalized Zernike coefficients excluding piston.', eq: ['\\sigma = \\sqrt{\\langle W^2\\rangle - \\langle W\\rangle^2} = \\sqrt{\\textstyle\\sum_{j>0} c_j^2}'], related: ['strehl', 'normalization', 'opd'], chapter: 'imaging', misconceptions: ['λ/14 RMS (S ≈ 0.8) is the Maréchal criterion for "diffraction limited", not a guarantee of good MTF at every frequency.'] },
];

export const glossaryById = (id: string) => GLOSSARY.find((g) => g.id === id);

export function searchGlossary(q: string): GlossaryEntry[] {
  const s = q.trim().toLowerCase();
  if (!s) return [...GLOSSARY].sort((a, b) => a.term.localeCompare(b.term));
  const score = (g: GlossaryEntry) => {
    const t = g.term.toLowerCase();
    if (t === s || g.id === s) return 0;
    if (t.startsWith(s)) return 1;
    if (t.includes(s) || g.aliases?.some((a) => a.toLowerCase().includes(s))) return 2;
    if (g.simple.toLowerCase().includes(s) || g.formal.toLowerCase().includes(s)) return 3;
    return 9;
  };
  return GLOSSARY.map((g) => [g, score(g)] as const).filter(([, v]) => v < 9).sort((a, b) => a[1] - b[1] || a[0].term.localeCompare(b[0].term)).map(([g]) => g);
}

/** Small computed visualization for an entry. */
export function GlossaryViz({ kind }: { kind: string }): ReactNode {
  switch (kind) {
    case 'wavefront': return <MiniMap f={(r) => r ** 4 - r * r} size={130} title="OPD map: balanced spherical" colorbar />;
    case 'phase': return <PhaseViz />;
    case 'pupil': return <MiniMap f={() => 1} cmap="gray" symmetric={false} size={110} title="circular pupil, ρ ≤ 1" />;
    case 'zernike': return <div className="row">{[[2, 2], [3, 1], [4, 0]].map(([n, m]) => <MiniMap key={`${n}${m}`} f={zfun(n, m)} size={80} title={`Z${n}^${m}`} />)}</div>;
    case 'orthogonality': return <div className="row"><MiniMap f={zfun(2, 2)} size={72} title="A" /><MiniMap f={zfun(2, -2)} size={72} title="B" /><MiniMap f={(r, t) => zfun(2, 2)(r, t) * zfun(2, -2)(r, t)} size={72} title="A·B: averages to 0" /></div>;
    case 'spherical': return <MiniMap f={(r) => r ** 4} size={110} title="ρ⁴" />;
    case 'coma': return <MiniMap f={(r, t) => r ** 3 * Math.sin(t)} size={110} title="ρ³ cos θ (field along y)" />;
    case 'astigmatism': return <MiniMap f={(r, t) => r * r * Math.sin(t) ** 2} size={110} title="ρ² cos² θ" />;
    case 'distortion': return <DistortionGrid k={0.12} />;
    case 'airy': return <AiryViz />;
    case 'psf': return <MiniMap f={(r) => airy(r * 3 * 3.8317)} cmap="inferno" symmetric={false} size={120} title="Airy PSF (to the 3rd dark ring)" />;
    case 'mtf': { const nu = Array.from({ length: 51 }, (_, i) => i / 50); return <LinePlot height={140} xLabel="ν = f / cutoff" yLabel="MTF" series={[{ x: nu, y: nu.map(mtfDiffractionLimited), label: 'perfect circular pupil' }]} legend="none" />; }
    case 'strehl': { const s = Array.from({ length: 51 }, (_, i) => (i / 50) * 0.25); return <LinePlot height={140} xLabel="RMS wavefront error (waves)" yLabel="Strehl (Maréchal)" series={[{ x: s, y: s.map((v) => Math.exp(-((2 * Math.PI * v) ** 2))), label: 'exp[−(2πσ)²]' }]} hlines={[{ y: 0.8, label: '0.8', color: 'var(--muted)', dash: '3 3' }]} legend="none" />; }
    case 'sin': { const t = Array.from({ length: 61 }, (_, i) => (i / 60) * 1.4); return <LinePlot height={140} xLabel="θ (rad)" yLabel="" series={[{ x: t, y: t.map(Math.sin), label: 'sin θ' }, { x: t, y: t, label: 'θ', dash: '4 3' }]} legend="tl" />; }
    case 'spatial-frequency': return <SpatialFreqViz />;
    default: return null;
  }
}

function PhaseViz() {
  const [w, setW] = useState(2);
  return (
    <div>
      <Slider label="Defocus" value={w} min={0} max={5} step={0.1} unit="λ" onChange={setW} />
      <MiniMap f={(r) => wrapPhase(2 * Math.PI * w * r * r)} cmap="viridis" symmetric={false} size={120} deps={[w]} title="phase, wrapped: one ring per wave" />
    </div>
  );
}

function AiryViz() {
  const [na, setNa] = useState(0.25);
  const r = Array.from({ length: 121 }, (_, i) => (i / 120) * 4);
  return (
    <div>
      <Slider label="NA" value={na} min={0.05} max={0.95} onChange={setNa} />
      <LinePlot height={140} xLabel="r (µm), λ = 550 nm" yLabel="I" series={[{ x: r, y: r.map((x) => airy((2 * Math.PI * na * x) / 0.55)), label: 'Airy' }]} vlines={[{ x: (0.61 * 0.55) / na, label: '0.61λ/NA', color: '#d9532c' }]} legend="none" />
    </div>
  );
}

function SpatialFreqViz() {
  const [f, setF] = useState(4);
  return (
    <div>
      <Slider label="cycles across the strip" value={f} min={1} max={20} step={1} onChange={setF} />
      <svg width="100%" viewBox="0 0 200 24" preserveAspectRatio="none" className="grating">
        {Array.from({ length: 200 }, (_, x) => { const v = Math.round(255 * (0.5 + 0.5 * Math.cos((2 * Math.PI * f * x) / 200))); return <rect key={x} x={x} y={0} width={1.2} height={24} fill={`rgb(${v},${v},${v})`} />; })}
      </svg>
    </div>
  );
}

export function DistortionGrid({ k, size = 150 }: { k: number; size?: number }) {
  const lines: string[] = [];
  const N = 8;
  const map = (x: number, y: number) => { const r2 = x * x + y * y; return [x * (1 + k * r2), y * (1 + k * r2)]; };
  for (let i = 0; i <= N; i++) {
    const a = -1 + (2 * i) / N;
    const h: string[] = [], v: string[] = [];
    for (let j = 0; j <= 40; j++) { const b = -1 + j / 20; const [x1, y1] = map(b, a); const [x2, y2] = map(a, b); h.push(`${x1},${y1}`); v.push(`${x2},${y2}`); }
    lines.push(h.join(' '), v.join(' '));
  }
  const s = 1.25 * (1 + Math.max(0, k) * 2);
  return (
    <svg width={size} height={size} viewBox={`${-s} ${-s} ${2 * s} ${2 * s}`} className="dist-grid" role="img" aria-label="Distorted grid">
      {lines.map((p, i) => <polyline key={i} points={p} />)}
    </svg>
  );
}
