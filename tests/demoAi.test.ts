import { describe, expect, it } from 'vitest';
import { demoCopilot, generateDemoExperiment } from '../src/lib/demoAi';
import { finalizeAiDraft } from '../src/lib/aiConfig';
import { getSimulation } from '../src/simulations/registry';

describe('offline demo experiment planner', () => {
  it('maps the six example prompts to implemented simulations with real parameters', () => {
    const pendulum = generateDemoExperiment({ prompt: 'Simulate a pendulum on Earth and the Moon.', difficulty: 'beginner' });
    expect(pendulum.status).toBe('supported');
    expect(pendulum.simulationId).toBe('simple_pendulum');
    expect(pendulum.parameters.gravity).toBe(1.62);
    expect(pendulum.parameters.length).toBe(2);
    expect(pendulum.caveats?.join(' ')).toMatch(/Compare/i);

    const waves = generateDemoExperiment({ prompt: 'Show constructive and destructive wave interference.' });
    expect(waves.simulationId).toBe('wave_interference');
    // "constructive" appears before "destructive" in the prompt, so phase 0 is the deterministic first match.
    expect(waves.parameters.phaseDiff).toBe(0);

    const matrix = generateDemoExperiment({ prompt: 'Visualise how a matrix rotates a two-dimensional object.' });
    expect(matrix.simulationId).toBe('matrix_transformations');
    expect(matrix.parameters.a).toBeCloseTo(0.866, 3);

    const gradient = generateDemoExperiment({ prompt: 'Demonstrate gradient descent with different learning rates.' });
    expect(gradient.simulationId).toBe('gradient_descent');
    expect(Number(gradient.parameters.learningRate)).toBeGreaterThan(0);

    const kmeans = generateDemoExperiment({ prompt: 'Explain how K-means clustering works.' });
    expect(kmeans.simulationId).toBe('kmeans_clustering');
    expect(kmeans.parameters.clusters).toBe(3);
    // The prompt mentions K-means and nothing else, so no random-init keyword should trigger.
    expect(kmeans.parameters.initMethod).toBe('kmeans++');

    const oscillating = generateDemoExperiment({ prompt: 'Compare two oscillating systems.' });
    expect(oscillating.simulationId).toBe('simple_pendulum');
    expect(oscillating.title).toMatch(/Comparing/i);
  });

  it('extracts explicit values and repairs out-of-range values with caveats', () => {
    const moon = generateDemoExperiment({ prompt: 'Pendulum of length 3.5 m on the Moon released from 40°.' });
    expect(moon.parameters.length).toBe(3.5);
    expect(moon.parameters.gravity).toBe(1.62);
    expect(moon.parameters.initialAngle).toBe(40);

    const bad = generateDemoExperiment({ prompt: 'Pendulum of length 500 m on Mars.' });
    expect(bad.status).toBe('supported');
    expect(bad.parameters.length).toBe(2); // default restored
    expect(bad.parameters.gravity).toBe(3.71);
    expect(bad.caveats?.join(' ')).toMatch(/Length/);

    const beats = generateDemoExperiment({ prompt: 'Show beats from two waves with different frequencies.' });
    expect(beats.parameters.frequency1).toBe(1.0);
    expect(beats.parameters.frequency2).toBe(0.8);

    const destructive = generateDemoExperiment({ prompt: 'Show destructive interference of two equal waves.' });
    expect(destructive.parameters.phaseDiff).toBe(180);

    const shear = generateDemoExperiment({ prompt: 'Show a shear matrix that preserves area.' });
    expect(shear.simulationId).toBe('matrix_transformations');
    expect(shear.parameters.a).toBe(1);
    expect(shear.parameters.b).toBe(1);
    expect(shear.parameters.c).toBe(0);
    expect(shear.parameters.d).toBe(1);
    const det = Number(shear.parameters.a) * Number(shear.parameters.d) - Number(shear.parameters.b) * Number(shear.parameters.c);
    expect(det).toBe(1);

    const diverge = generateDemoExperiment({ prompt: 'Show gradient descent diverging with a learning rate of 2.1.' });
    expect(diverge.parameters.learningRate).toBe(2.1);

    const k6 = generateDemoExperiment({ prompt: 'Run k-means with k = 5 on 120 points using concentric rings.' });
    expect(k6.parameters.clusters).toBe(5);
    expect(k6.parameters.points).toBe(120);
    expect(k6.parameters.distribution).toBe('rings');

    const customFn = generateDemoExperiment({ prompt: 'Explore f(x) = x^2 - 4x + 3 and its derivative.' });
    expect(customFn.simulationId).toBe('function_explorer');
    expect(customFn.parameters.family).toBe('custom');
    expect(customFn.parameters.expression).toContain('4*x');
  });

  it('returns an honest unsupported result without silently substituting an unrelated lab', () => {
    const projectile = generateDemoExperiment({ prompt: 'Simulate projectile motion with air resistance.' });
    expect(projectile.status).toBe('unsupported');
    expect(projectile.simulationId).toBeNull();
    expect(projectile.parameters).toEqual({});
    expect(projectile.suggestions?.length).toBeGreaterThanOrEqual(2);
    for (const suggestion of projectile.suggestions ?? []) {
      expect(getSimulation(suggestion.simulationId)).toBeDefined();
    }

    const standing = generateDemoExperiment({ prompt: 'Show a standing wave in a vibrating string.' });
    expect(standing.status).toBe('unsupported');
    expect(standing.description).toMatch(/Standing waves/i);
  });
});

describe('AI draft finalisation and guards', () => {
  it('rejects unknown simulation ids and converts them to unsupported with real suggestions', () => {
    const result = finalizeAiDraft({
      status: 'supported',
      simulationId: 'quantum_tunnelling',
      title: 'Quantum tunnelling',
      parameters: { barrierWidth: 2 },
    });
    expect(result.status).toBe('unsupported');
    expect(result.simulationId).toBeNull();
    expect(result.suggestions?.every((s) => Boolean(getSimulation(s.simulationId)))).toBe(true);
    expect(result.description).toMatch(/not one of the implemented/i);
  });

  it('sanitises untrusted AI parameters and surfaces visible caveats', () => {
    const result = finalizeAiDraft({
      status: 'supported',
      simulationId: 'simple_pendulum',
      title: 'Lunar pendulum',
      parameters: { length: '3.5', gravity: 1.62, initialAngle: 500, bogus: 42 },
      difficulty: 'beginner',
      learningObjectives: ['Relate period to gravity'],
    });
    expect(result.status).toBe('supported');
    expect(result.parameters.length).toBe(3.5);
    expect(result.parameters.gravity).toBe(1.62);
    expect(result.parameters.initialAngle).toBe(15);
    expect(result.caveats?.join(' ')).toMatch(/Initial angle/);
    expect(result.caveats?.join(' ')).toMatch(/Unrecognised parameter/i);
    expect(result.difficulty).toBe('beginner');
    expect(result.learningObjectives).toEqual(['Relate period to gravity']);
  });
});

describe('offline Copilot grounding', () => {
  const meta = getSimulation('simple_pendulum')!;
  const params = { ...meta.defaultParams, gravity: 1.62 };
  const result = meta.compute(params);

  it('quotes actual measurements in explanations and mathematics', () => {
    const explain = demoCopilot(meta, params, result, 'beginner', 'explain', 'Explain this experiment.');
    expect(explain.answer).toContain(result.measurements[0].value);
    expect(explain.answer).toContain('Moon');
    expect(explain.followUpQuestions.length).toBeGreaterThanOrEqual(2);

    const math = demoCopilot(meta, params, result, 'advanced', 'math', 'Explain the mathematics.');
    expect(math.answer).toContain('$$');
    expect(math.answer).toContain('T_0');
    expect(math.answer).toContain(result.measurements[0].value);
  });

  it('grounds predictions in the difference between the current and default runs', () => {
    const prediction = demoCopilot(meta, params, result, 'intermediate', 'predict', 'What changed?');
    const base = meta.compute(meta.defaultParams);
    expect(prediction.answer).toContain(base.measurements[0].value);
    expect(prediction.answer).toContain(result.measurements[0].value);
    expect(prediction.answer).toMatch(/Gravitational acceleration/);
    expect(prediction.uncertainty).toMatch(/not a live AI forecast/i);
  });

  it('produces quiz, misconception and real-world responses without inventing measurements', () => {
    const quiz = demoCopilot(meta, params, result, 'intermediate', 'quiz', 'Quiz me.');
    expect(quiz.answer).toContain(result.measurements[0].value);
    const misconceptions = demoCopilot(meta, params, result, 'intermediate', 'misconceptions', 'Myths?');
    expect(misconceptions.answer).toMatch(/Myth:/);
    const real = demoCopilot(meta, params, result, 'intermediate', 'real-world', 'Applications?');
    expect(real.answer).toContain(result.measurements[0].value);
  });
});
