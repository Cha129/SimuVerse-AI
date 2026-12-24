import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { buildCopilotHistory } from '../src/components/Copilot';
import Studio from '../src/pages/Studio';

const pair = (contextKey: string, question: string, answer: string) => ({ contextKey, question, answer });

describe('Copilot conversation context', () => {
  it('uses only recent whole pairs from the exact context, respecting the message count and length limits', () => {
    const pairs = [pair('here', 'old', 'old'), pair('away', 'another run', 'answer'), pair('here', 'q'.repeat(1300), 'a'.repeat(8100))];
    expect(buildCopilotHistory(pairs, 'here', 3)).toEqual([
      { role: 'user', content: 'q'.repeat(1200) },
      { role: 'assistant', content: 'a'.repeat(8000) },
    ]);
    expect(buildCopilotHistory(pairs, 'here', 0)).toEqual([]);
    expect(buildCopilotHistory(Array.from({ length: 60 }, () => pairs[0]), 'here', 200)).toHaveLength(100);
  });
});

describe('Studio diagram workflow', () => {
  it('shows the text-only limitation and offers the prompt as an alternative', () => {
    const html = renderToString(createElement(StaticRouter, { location: '/studio' }, createElement(Studio)));
    expect(html).toContain('text-only');
    expect(html).toContain('Describe the image in the prompt');
    expect(html).toContain('Generate Experiment');
    expect(html).not.toContain('image is sent');
  });
});
