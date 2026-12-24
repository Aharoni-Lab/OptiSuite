import { describe, it, expect } from 'vitest';
import {
  traceRay, refract, pathHits, shooterLevel, seidelStrehl, seidelCase, makePsfRenderer, SEIDEL_ACTIVE,
  glassN, glassV, doubletFocus, achromatShare, LINES, ACHRO_RULES, ACHRO_S, sensorPath, achromatSharpness, type RayScene,
} from '../src/learn/games/arcade';
import { seeded } from '../src/learn/games/logic';

describe('arcade games', () => {
  it('2D ray tracer obeys Snell, total internal reflection and mirrors', () => {
    const scene: RayScene = { w: 400, h: 400, media: [{ name: 'water', n: 1.33, pts: [{ x: 0, y: 200 }, { x: 400, y: 200 }, { x: 400, y: 400 }, { x: 0, y: 400 }] }], mirrors: [], walls: [] };
    const th = 0.6, p = traceRay(scene, { x: 100, y: 0 }, { x: Math.sin(th), y: Math.cos(th) });
    const [a, b, c] = p.pts, th2 = Math.atan2(c.x - b.x, c.y - b.y);
    expect(b.y).toBeCloseTo(200, 6); expect(a.y).toBe(0);
    expect(Math.sin(th)).toBeCloseTo(1.33 * Math.sin(th2), 6);
    // from inside water beyond the critical angle (48.8°): totally reflected
    expect(refract({ x: Math.sin(0.9), y: -Math.cos(0.9) }, { x: 0, y: 1 }, 1.33, 1)).toBeNull();
    expect(refract({ x: Math.sin(0.8), y: -Math.cos(0.8) }, { x: 0, y: 1 }, 1.33, 1)).not.toBeNull();
    const up = traceRay(scene, { x: 100, y: 300 }, { x: Math.sin(0.9), y: -Math.cos(0.9) });
    expect(up.tir.length).toBeGreaterThan(0);
    // a 45° mirror turns a ray by 90°
    const m = traceRay({ w: 400, h: 400, media: [], mirrors: [{ a: { x: 150, y: 250 }, b: { x: 250, y: 150 } }], walls: [] }, { x: 0, y: 200 }, { x: 1, y: 0 });
    expect(m.pts[1].x).toBeCloseTo(200, 6); expect(m.pts[2].x).toBeCloseTo(200, 6); expect(m.pts[2].y).toBeCloseTo(0, 6);
    expect(pathHits(m.pts, { x: 205, y: 100 }, 6)).toBeGreaterThan(0);
    expect(pathHits(m.pts, { x: 230, y: 100 }, 6)).toBe(-1);
  });

  it('every Snell shooter target zone can be hit by some aim', () => {
    for (const lv of [0, 1, 2] as const) {
      const L = shooterLevel(lv);
      for (const z of L.zones) {
        const c = { x: (z.x0 + z.x1) / 2, y: (z.y0 + z.y1) / 2 };
        let reachable = 0;
        for (let i = 0; i < 1440; i++) {
          const a = (2 * Math.PI * i) / 1440, p = traceRay(L.scene, L.turret, { x: Math.cos(a), y: Math.sin(a) });
          for (let x = z.x0; x <= z.x1; x += 20) if (pathHits(p.pts, { x, y: c.y }, 12) >= 0) { reachable++; break; }
        }
        expect(reachable, `level ${lv}`).toBeGreaterThan(3);
      }
    }
    // the advanced arena: the targets cannot be hit by a straight shot
    const L2 = shooterLevel(2);
    const straight = { ...L2.scene, media: [], mirrors: [] };
    for (let i = 0; i < 720; i++) {
      const a = (2 * Math.PI * i) / 720, p = traceRay(straight, L2.turret, { x: Math.cos(a), y: Math.sin(a) });
      expect(p.pts[p.pts.length - 1].y).toBeGreaterThan(90);
    }
  });

  it('Seidel detective: Strehl, cases and the PSF renderer', () => {
    expect(seidelStrehl([0, 0, 0])).toBe(1);
    expect(seidelStrehl([0.075])).toBeCloseTo(0.8, 1);
    const r = seeded(3);
    for (const lv of [0, 1, 2] as const) for (let k = 0; k < 50; k++) {
      const c = seidelCase(lv, r, 'defocus');
      expect(SEIDEL_ACTIVE[lv]).toContain(c.id); expect(c.id).not.toBe('defocus');
      expect(Math.abs(c.jump)).toBeGreaterThan(0.1);
    }
    const R = makePsfRenderer(), perfect = R.render([0, 0, 0, 0, 0, 0]), c0 = (R.w * R.w - 1) / 2;
    expect(perfect[c0]).toBeCloseTo(1, 6);
    const blurred = R.render([0.06, 0, 0, 0, 0, 0]);
    expect(blurred[c0]).toBeCloseTo(seidelStrehl([0.06]), 1);
  });

  it('achromat: glass data, achromat condition and scoring', () => {
    expect(glassN('N-BK7', LINES.d)).toBeCloseTo(1.5168, 3); expect(glassV('N-BK7')).toBeCloseTo(64.2, 0);
    expect(glassN('F2', LINES.d)).toBeCloseTo(1.6200, 3); expect(glassV('F2')).toBeCloseTo(36.4, 0);
    expect(glassN('N-SF11', LINES.d)).toBeCloseTo(1.7847, 3); expect(glassV('N-SF11')).toBeCloseTo(25.7, 0);
    expect(glassN('N-FK51A', LINES.d)).toBeCloseTo(1.4866, 3); expect(glassV('N-FK51A')).toBeCloseTo(84.5, 0);
    // singlet (s = 0): F to C focal shift ≈ f/V
    const shift = doubletFocus('N-BK7', 'F2', 100, 0, LINES.C) - doubletFocus('N-BK7', 'F2', 100, 0, LINES.F);
    expect(shift).toBeCloseTo(100 / 64.2, 1);
    for (const [cr, fl] of [['N-BK7', 'F2'], ['N-FK51A', 'N-SF11']] as const) {
      const s = achromatShare(cr, fl);
      expect(s).toBeLessThan(0);
      const fF = doubletFocus(cr, fl, 100, s, LINES.F), fC = doubletFocus(cr, fl, 100, s, LINES.C), fd = doubletFocus(cr, fl, 100, s, LINES.d);
      expect(Math.abs(fF - fC)).toBeLessThan(1e-9); expect(fd).toBeCloseTo(100, 9);
      // secondary spectrum: the d focus is off by roughly f/2000, smaller than each level's tolerance
      expect(Math.abs(fd - fF)).toBeLessThan(0.1);
    }
    // the best achievable sharpness on every level and glass pair is good enough to score
    for (const rule of ACHRO_RULES) for (const [cr, fl] of rule.glasses) {
      let best = 0;
      for (let s = ACHRO_S[0]; s <= ACHRO_S[1]; s += 0.002) {
        const foci = rule.colors.map((i) => doubletFocus(cr as never, fl as never, 100, s, [LINES.g, LINES.F, LINES.d, LINES.C][i]));
        best = Math.max(best, achromatSharpness(foci, (Math.max(...foci) + Math.min(...foci)) / 2, rule.tol).sharp);
      }
      expect(best).toBeGreaterThan(0.6);
      // a singlet never scores
      const f0 = rule.colors.map((i) => doubletFocus(cr as never, fl as never, 100, 0, [LINES.g, LINES.F, LINES.d, LINES.C][i]));
      expect(achromatSharpness(f0, (Math.max(...f0) + Math.min(...f0)) / 2, rule.tol).sharp).toBeLessThan(0.01);
    }
    for (let t = 0; t < 200; t += 0.5) { const z = sensorPath(t, 0.2, 1.3); expect(z).toBeGreaterThan(70); expect(z).toBeLessThan(130); }
  });
});
