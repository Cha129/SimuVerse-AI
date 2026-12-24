import { describe, expect, it } from 'vitest';
import {
  circularSpeed,
  escapeSpeed,
  G,
  M_EARTH,
  orbitalElements,
  simulateOrbit,
} from '../src/simulations/orbitalMechanics/engine';

const AU = 1e7;

describe('orbital mechanics engine', () => {
  it('computes circular and escape speeds from μ = GM', () => {
    const mu = G * M_EARTH;
    expect(circularSpeed(1, 2)).toBeCloseTo(Math.sqrt(mu / (2 * AU)), 8);
    expect(escapeSpeed(1, 2) / circularSpeed(1, 2)).toBeCloseTo(Math.SQRT2, 12);
    expect(circularSpeed(1, 2) / 1000).toBeCloseTo(4.4646, 3);
  });

  it('identifies an exact circular orbit with near-zero eccentricity and the right period', () => {
    const vc = circularSpeed(1, 2);
    const elements = orbitalElements(1, 2 * AU, vc);
    expect(elements.classification).toBe('circular');
    expect(elements.bound).toBe(true);
    expect(elements.eccentricity).toBeLessThan(1e-6);
    const expectedPeriod = 2 * Math.PI * Math.sqrt((2 * AU) ** 3 / (G * M_EARTH));
    expect(elements.period).toBeCloseTo(expectedPeriod, 4);
    expect(elements.specificEnergy).toBeCloseTo(-(G * M_EARTH) / (2 * 2 * AU), 6);

    const result = simulateOrbit({ centralMass: 1, initialDistance: 2, initialVelocity: vc / 1000 });
    expect(result.measurements.find((m) => m.label === 'Orbit class')?.value).toBe('Circular orbit');
    // The radius should remain within a small tolerance of 2 × 10^7 m over several orbits.
    for (const sample of result.samples) {
      expect(sample.r).toBeGreaterThan(2 * AU * 0.999);
      expect(sample.r).toBeLessThan(2 * AU * 1.001);
    }
    expect(result.energyDriftPct).toBeLessThan(0.01);
    expect(result.truncated).toBe(false);
  });

  it('produces a bound ellipse when launched below circular speed (launch point is apoapsis)', () => {
    const elements = orbitalElements(1, 2 * AU, 3300);
    expect(elements.classification).toBe('elliptical');
    expect(elements.bound).toBe(true);
    expect(elements.eccentricity).toBeGreaterThan(0.4);
    expect(elements.eccentricity).toBeLessThan(0.5);
    // v0 = 3.3 km/s is below circular speed at 2×10^7 m, so r0 is apoapsis; periapsis is smaller.
    expect(elements.apoapsis).toBeCloseTo(2 * AU, 2);
    expect(elements.periapsis!).toBeLessThan(elements.apoapsis!);
    expect(elements.v0).toBeLessThan(Math.sqrt(elements.mu / elements.r0));

    const result = simulateOrbit({ centralMass: 1, initialDistance: 2, initialVelocity: 3.3 });
    expect(result.measurements.find((m) => m.label === 'Orbit class')?.value).toBe('Elliptical orbit');
    expect(result.samples[1].r).toBeLessThan(2 * AU);
    expect(result.energyDriftPct).toBeLessThan(0.05);
    expect(result.summary).toMatch(/ellipse/i);
  });

  it('classifies speeds at or above escape speed as unbound', () => {
    const escape = escapeSpeed(1, 2) / 1000;
    const parabolic = orbitalElements(1, 2 * AU, escape * 1000);
    expect(parabolic.bound).toBe(false);
    expect(parabolic.classification).toBe('parabolic');
    expect(parabolic.period).toBeNull();
    expect(parabolic.apoapsis).toBeNull();

    const result = simulateOrbit({ centralMass: 1, initialDistance: 2, initialVelocity: 7 });
    expect(result.measurements.find((m) => m.label === 'Orbit class')?.value).toBe('Hyperbolic escape');
    expect(result.measurements.find((m) => m.label === 'Orbital period')?.value).toBe('Unbound');
    expect(result.elements.specificEnergy).toBeGreaterThan(0);
    expect(result.maxRadius).toBeGreaterThan(2 * AU);
    expect(result.samples.length).toBeGreaterThan(50);
    expect(result.truncated).toBe(true);
  });

  it('keeps the integrator stable and the measurements finite', () => {
    const result = simulateOrbit({ centralMass: 1, initialDistance: 2, initialVelocity: 4.465 });
    expect(result.samples.length).toBeGreaterThan(1000);
    expect(result.duration).toBeGreaterThan(0);
    expect(result.graphs).toHaveLength(2);
    expect(result.graphs[0].series[0].data.length).toBeGreaterThan(100);
    for (const sample of result.samples) {
      expect(Number.isFinite(sample.x)).toBe(true);
      expect(Number.isFinite(sample.speed)).toBe(true);
      expect(sample.r).toBeGreaterThan(0);
    }
    expect(result.energyDriftPct).toBeLessThan(0.05);
    expect(() => simulateOrbit({ centralMass: 0, initialDistance: 2, initialVelocity: 4 })).toThrow();
    expect(() => simulateOrbit({ centralMass: 1, initialDistance: -1, initialVelocity: 4 })).toThrow();
    expect(() => simulateOrbit({ centralMass: 1, initialDistance: 2, initialVelocity: Number.NaN })).toThrow();
  });
});
