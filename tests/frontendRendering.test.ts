import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { RichText } from '../src/components/MathText';

const render = (text: string) => renderToStaticMarkup(createElement(RichText, { text }));

describe('Copilot answer rendering', () => {
  it('renders a still-open code fence literally, including math delimiters and raw tags', () => {
    const html = render('Here is a sketch:\n```js\n<img src=x>\nconst price = "$x$";');
    expect(html).toMatch(/<pre[^>]*><code>&lt;img src=x&gt;/);
    expect(html).toContain('$x$');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('katex');
  });

  it('resumes normal Markdown and math after a closed fence', () => {
    const html = render('~~~\n**literal**\n~~~\n## Result\n1. *Observe* `value` and $x^2$.\n\n$$E=mc^2$$');
    expect(html).toContain('<code>**literal**</code>');
    expect(html).toMatch(/<h[234][^>]*>Result<\/h[234]>/);
    expect(html).toContain('<ol');
    expect(html).toContain('<em>Observe</em>');
    expect(html).toContain('<code>value</code>');
    expect(html).toContain('math-inline');
    expect(html).toContain('katex-display');
  });

  it('leaves model HTML as text and does not link an unsafe URL', () => {
    const html = render('<script>alert(1)</script> [link](javascript:alert(1))');
    expect(html).toContain('&lt;script&gt;');
    expect(html).not.toContain('<a ');
  });
});
