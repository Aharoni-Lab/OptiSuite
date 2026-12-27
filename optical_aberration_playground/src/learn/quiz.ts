/**
 * Three check-yourself questions per chapter. The right answer is written first and shuffled for display.
 * The telescope chapter has its own list at its end.
 */
export interface QuizItem { q: string; a: [right: string, ...wrong: string[]]; why: string }
const x = (q: string, a: QuizItem['a'], why: string): QuizItem => ({ q, a, why });

export const QUIZ: Record<string, QuizItem[]> = {
  wavefronts: [
    x('How does a ray meet a wavefront (in ordinary glass or air)?', ['At a right angle', 'Along its surface', 'At the critical angle'], 'Rays point in the direction the wavefront moves, so they are perpendicular to it. A bent wavefront therefore means misdirected rays.'),
    x('Light crosses 10 mm of glass with n = 1.5. What is its optical path length?', ['15 mm', '10 mm', '6.7 mm'], 'OPL = n × distance. The light needs as long as it would for 15 mm of vacuum.'),
    x('A lens has a wavefront error of zero. How small is the image of a point?', ['As small as diffraction allows', 'Infinitely small', 'It depends on the magnification only'], 'With no aberration the spot is the Airy pattern, whose size is set by the wavelength and the NA.'),
  ],
  images: [
    x('An object stands inside the focal length of a converging lens. What do you get?', ['An upright, enlarged virtual image', 'An upside-down real image', 'No image of any kind'], 'The rays leave the lens still diverging. Traced backward they meet on the object’s side: that is a magnifying glass.'),
    x('In which case can total internal reflection happen?', ['From glass into air', 'From air into glass', 'In both directions'], 'It needs a refracted angle beyond 90°, which can occur only when light goes toward a lower index.'),
    x('You turn a thick plano-convex lens around. What changes?', ['The back focal distance', 'The effective focal length', 'Both'], 'The EFL is a property of the lens in both directions. The principal planes sit in a different place relative to the last surface, so the BFD changes.'),
  ],
  apertures: [
    x('You close the iris of a camera lens halfway. What happens to the picture?', ['All of it gets darker', 'The edges are cut off', 'Everything gets smaller'], 'The iris is the aperture stop. It narrows the cone of light from every point, but each point is still imaged.'),
    x('Which ray goes through the center of the stop?', ['The chief ray', 'The marginal ray', 'Every ray from the axis'], 'The chief ray comes from the edge of the field and crosses the center of the stop. The marginal ray grazes the rim.'),
    x('A lens has f = 100 mm and an entrance pupil of 25 mm. What is its f-number?', ['f/4', 'f/2.5', 'f/0.25'], 'N = f/D = 100/25 = 4. D is the entrance pupil, not the glass diameter.'),
  ],
  diffraction: [
    x('You make a slit narrower. What happens to the pattern far away?', ['It gets wider', 'It gets narrower', 'It only gets dimmer'], 'The angular width is about λ/a. A smaller opening spreads light more.'),
    x('Which color does a grating turn most?', ['Red', 'Violet', 'All the same'], 'sin θ = mλ/d grows with the wavelength. A prism does the opposite.'),
    x('What does the blaze angle of a grating control?', ['Which order gets most of the light', 'The angles of the orders', 'The wavelength of the light'], 'The spacing sets the angles. The tilt of the facets sets how the light is shared among them.'),
  ],
  interference: [
    x('Two equal beams are in phase at a point. How does the intensity compare with one beam?', ['4 times', '2 times', 'The same'], 'The fields add to 2, and intensity is the square: 4. Elsewhere it is lower, so energy is conserved.'),
    x('Fringes are sharp in the center and fade away to the sides. What is missing?', ['Temporal coherence', 'Spatial coherence', 'Polarization'], 'The path difference grows to the sides. A wide spectrum only allows fringes close to zero path difference.'),
    x('How thick is a single-layer anti-reflection coating?', ['A quarter of the wavelength inside the film', 'Half of the wavelength inside the film', 'Many wavelengths'], 'The light reflected at the bottom then travels half a wavelength farther and cancels the light reflected at the top.'),
  ],
  polarization: [
    x('A half-wave plate is turned by 10°. How far does linear polarization turn?', ['20°', '10°', '45°'], 'The plate mirrors the direction about its axis, which doubles the angle.'),
    x('Two polarizers are crossed. You put a third between them at 45°. What happens?', ['Some light gets through', 'It stays dark', 'It is as bright as with no polarizers'], 'Each polarizer leaves light with a new direction. The middle one gives the last one something to pass.'),
    x('How can you tell circular from unpolarized light?', ['With a quarter-wave plate and a polarizer', 'With a polarizer alone', 'With a color filter'], 'A polarizer alone passes half of either. The quarter-wave plate turns circular light into linear light, which the polarizer can then block.'),
  ],
  beams: [
    x('You move twice as far from a lit wall. How bright does it look?', ['The same', 'Half as bright', 'A quarter as bright'], 'You see its radiance, which does not change with distance. The wall only covers a smaller angle.'),
    x('Why can an LED not be focused into a single-mode fiber efficiently?', ['Its étendue is far too large', 'Its wavelength is wrong', 'It is not bright enough in total power'], 'A smaller image comes with steeper angles. The product cannot shrink below that of the source.'),
    x('You make the waist of a laser beam half as wide. What happens far away?', ['The beam spreads twice as fast', 'The beam spreads half as fast', 'Nothing'], 'θ = λ/(πw₀): a tighter waist means a wider cone.'),
  ],
  orders: [
    x('Spherical aberration is called third-order. What is the degree of its wavefront term?', ['4', '3', '2'], 'The ray error is the slope of the wavefront. Taking a slope lowers the power by one, from ρ⁴ to ρ³.'),
    x('What does the Zernike index n count?', ['The highest power of ρ in that mode', 'Powers of ρ and H together', 'The number of lens elements'], 'Zernike order looks only at the pupil. The Seidel degree adds the powers of field and pupil.'),
    x('Two programs both report “Z8”. Is it the same aberration?', ['Not necessarily: the numbering schemes differ', 'Yes, always', 'Only at the same wavelength'], 'OSA, Noll and Fringe numbering put different modes at the same number. Always state the convention.'),
  ],
  seidel: [
    x('Which Seidel aberration can blur the center of the field?', ['Spherical aberration', 'Coma', 'Astigmatism'], 'It is the only one of the five with no dependence on H. The others vanish on the axis.'),
    x('Which one moves image points without blurring them?', ['Distortion', 'Coma', 'Field curvature'], 'Distortion is a tilt of the wavefront that depends on the field: each point stays sharp but lands in the wrong place.'),
    x('You halve the aperture. How does the wavefront error of spherical aberration change?', ['To 1/16', 'To 1/2', 'To 1/8'], 'It grows as ρ⁴, and (1/2)⁴ = 1/16.'),
  ],
  'ray-fans': [
    x('A ray fan is a straight, tilted line. What is wrong?', ['Defocus', 'Coma', 'Spherical aberration'], 'The ray error grows in proportion to pupil height, which is what defocus does. Refocusing makes the line flat.'),
    x('Which shape does pure coma give in the tangential fan?', ['A parabola', 'An S-curve', 'A straight line'], 'Coma is W ∝ ρ³, so its slope is ρ²: both rims of the pupil miss to the same side.'),
    x('The tangential and sagittal fans are straight lines with different slopes. What is it?', ['Astigmatism', 'Distortion', 'Pure defocus'], 'Two different slopes mean two different best focus positions.'),
  ],
  zernike: [
    x('What does it mean that Zernike modes are orthogonal?', ['Each coefficient can be found without knowing the others', 'They are drawn at right angles', 'They never appear together'], 'The overlap of two different modes over the circle is zero, so adding a mode to a fit does not change the others.'),
    x('How do you get the RMS error from orthonormal coefficients?', ['Square them, add, take the root', 'Add them', 'Take the largest one'], 'Because the modes do not overlap, their variances add. Leave out piston.'),
    x('Are Zernike polynomials valid for any pupil?', ['Only orthogonal over the one they are made for, a full circle', 'Yes, for every shape', 'Only for spherical lenses'], 'For a square or annular pupil they still describe the shape, but they are no longer orthogonal.'),
  ],
  'seidel-zernike': [
    x('What does Zernike spherical Z₄⁰ contain?', ['ρ⁴, ρ² and a constant', 'Only ρ⁴', 'ρ⁴ and ρ³'], 'It is 6ρ⁴ − 6ρ² + 1 before scaling: spherical aberration with the best amount of defocus already added.'),
    x('You measure the same wavefront over a smaller pupil. Do the Zernike coefficients change?', ['Yes, although the wavefront is the same', 'No, never', 'Only the piston term'], 'Coefficients describe the wavefront over one particular circle. Another circle gives other numbers.'),
    x('Which description shows how an aberration grows with field?', ['Seidel', 'Zernike', 'Neither'], 'Seidel terms contain H explicitly. Zernike coefficients describe one field point at a time.'),
  ],
  imaging: [
    x('How do you get the PSF from the pupil?', ['Fourier-transform the pupil function, then square', 'Square the wavefront error', 'Average the ray errors'], 'The lens performs the Fourier transform and the detector squares the field.'),
    x('Two lenses have the same resolution limit. Can their images look different?', ['Yes, if their MTF curves differ on the way there', 'No', 'Only in color'], 'Resolution is one point on the MTF. Contrast at coarser detail matters more for how a picture looks.'),
    x('What does a Strehl ratio of 0.8 mean?', ['The peak of the PSF is 80% of the perfect one', '80% of the light reaches the sensor', 'Resolution is 80% of the limit'], 'It compares peak heights. The rest of the light still arrives, but outside the central peak.'),
  ],
  tradeoffs: [
    x('You stop a lens down from f/8 to f/22. What usually happens?', ['Diffraction makes the image softer', 'It keeps getting sharper', 'Nothing'], 'By f/8 most aberrations are small. Beyond that, the Airy disk grows with the f-number.'),
    x('Which blur shrinks fastest when you stop down?', ['Spherical aberration', 'Astigmatism', 'Lateral color'], 'Its ray error goes as aperture³. Astigmatism goes as aperture, and lateral color does not change.'),
    x('Does a higher NA always give a better image?', ['Only if the aberrations stay small', 'Yes', 'No, it never helps'], 'A higher NA shrinks the Airy disk, but aberrations grow quickly with it.'),
  ],
  measuring: [
    x('A star looks different inside and outside focus. Which aberration would do that?', ['Spherical aberration', 'Coma', 'None: that is normal'], 'Even aberrations break the symmetry through focus. Pure coma looks the same on both sides.'),
    x('What does one lenslet of a Shack–Hartmann sensor measure?', ['The average tilt of its patch of the wavefront', 'The height of the wavefront', 'The color of the light'], 'The spot moves in proportion to the slope. Heights follow only after combining all patches.'),
    x('A mirror surface has a bump 100 nm high. How large is the wavefront error?', ['200 nm', '100 nm', '50 nm'], 'On reflection the light covers the height of the bump twice.'),
  ],
  lenses: [
    x('Why do most lenses have spherical surfaces?', ['They are easy to grind and test', 'They focus best', 'They have no aberrations'], 'Two surfaces rubbed together become spheres on their own. The shape is convenient, not ideal.'),
    x('What does a cylindrical lens make from a round parallel beam?', ['A line', 'A point', 'A ring'], 'It focuses in one direction only. An axicon would make a ring.'),
    x('What does one aspheric surface correct most directly?', ['Spherical aberration', 'Field curvature', 'Axial color'], 'The added terms change the wavefront as ρ⁴ and higher. Color and field curvature need glass choice and power distribution.'),
  ],
  correcting: [
    x('How do you correct axial color?', ['Combine two glasses with different dispersion', 'Stop down until it is gone', 'Use one aspheric surface'], 'A crown and a flint element with opposite powers can bring two colors to one focus: an achromat.'),
    x('Which aberrations vanish in a perfectly symmetric system at 1:1?', ['Coma, distortion and lateral color', 'Spherical aberration and astigmatism', 'All of them'], 'They are odd in the field, so the second half cancels the first. Even ones add.'),
    x('What is a compensator?', ['An adjustment made after assembly to win back quality', 'A spare lens', 'A software filter'], 'Refocusing is the most common one. It lets the other tolerances be looser.'),
  ],
  specs: [
    x('Same sensor, longer focal length. What happens to the field of view?', ['It gets narrower', 'It gets wider', 'It stays the same'], 'tan(half-angle) = sensor size / (2f).'),
    x('How can you get more depth of field?', ['Use a smaller aperture', 'Use a higher NA', 'Move closer'], 'A narrower cone of light stays small over a longer distance. The price is less light and more diffraction.'),
    x('What does raising the ISO do?', ['Amplifies the signal after it is collected', 'Collects more light', 'Makes the pixels larger'], 'Gain brightens the picture. The number of photons, and so the shot noise, stays what it was.'),
  ],
  sensors: [
    x('How small should pixels be to sample the finest detail a lens passes?', ['Two per period of that detail', 'One per period', 'Ten per period'], 'That is the Nyquist condition. With larger pixels, fine patterns turn into false coarse ones.'),
    x('A pixel collects 10,000 electrons. How large is the shot noise?', ['100 electrons', '10 electrons', '1,000 electrons'], 'The square root of the count: a signal-to-noise ratio of 100.'),
    x('What does a 16-bit output guarantee?', ['65,536 steps, not a larger dynamic range', 'A dynamic range of 65,536 : 1', 'Lower noise'], 'Dynamic range is full well divided by read noise. Extra bits only divide it more finely.'),
  ],
  microscopy: [
    x('What does the dichroic do in a fluorescence microscope?', ['Reflects excitation and passes emission', 'Magnifies the image', 'Makes the light coherent'], 'Emission has a longer wavelength (Stokes shift), so a mirror that depends on color can separate the two.'),
    x('A 40×/0.65 and a 40×/1.3 objective: which resolves finer detail?', ['The 1.3', 'The 0.65', 'Both the same'], 'Resolution depends on NA. The magnification only has to be large enough for the pixels.'),
    x('What does Köhler illumination give you?', ['Even light, with no image of the lamp on the sample', 'A higher NA objective', 'Optical sectioning'], 'The lamp is imaged into the back aperture, not onto the sample.'),
  ],
  'microscopy-methods': [
    x('How does two-photon excitation reject out-of-focus light?', ['Out-of-focus dye is hardly excited at all', 'A pinhole blocks it', 'Software removes it'], 'Excitation goes as intensity squared, so it happens almost only at the focus. All emitted light can then be collected.'),
    x('What is the main benefit of light-sheet microscopy for living samples?', ['Only the plane being imaged is lit', 'It needs no fluorescence', 'It has no diffraction limit'], 'Light comes from the side in a thin sheet, so the rest of the sample is spared.'),
    x('Can deconvolution recover detail beyond the cutoff of the MTF?', ['Not directly: nothing was recorded there', 'Yes, always', 'Only in color images'], 'It restores contrast that was weakened. Where the MTF is zero there is no signal to restore, and only prior knowledge can fill the gap.'),
  ],
};
