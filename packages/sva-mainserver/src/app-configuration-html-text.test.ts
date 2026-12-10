import { describe, expect, it } from 'vitest';

import { htmlTextProjection, paragraphsOf } from './app-configuration-html-text.js';

describe('Form intro text (events, decision 5)', () => {
  it('treats plain text without < and & as paragraphs only', () => {
    expect(htmlTextProjection('Schicken Sie uns Ihre Veranstaltung.')).toEqual({
      value: 'Schicken Sie uns Ihre Veranstaltung.',
      html: false,
    });
  });

  it('reads attribute-free <p> separated by whitespace as lines and decodes the five entities', () => {
    expect(
      htmlTextProjection(
        '<p>Tipps &lt;b&gt;&amp; Hinweise&lt;/b&gt;</p>\n <p>&quot;Zwei&quot; &#39;x&#39;</p>'
      )
    ).toEqual({ value: 'Tipps <b>& Hinweise</b>\n"Zwei" \'x\'', html: false });
  });

  it('marks anything else as HTML stock', () => {
    for (const raw of [
      '<p><a href="https://x.de">Link</a></p>',
      '<p class="a">Text</p>',
      'A & B',
      '<p>a &nbsp; b</p>',
      'Text <br>',
      '<p>a</p>text',
      'a < b',
    ])
      expect(htmlTextProjection(raw)).toEqual({ value: raw, html: true });
  });

  it('escapes & < > " \' and writes one <p> per non-empty line', () => {
    expect(paragraphsOf('Tipps <b>& Hinweise</b>')).toBe(
      '<p>Tipps &lt;b&gt;&amp; Hinweise&lt;/b&gt;</p>'
    );
    expect(paragraphsOf('Eins\r\n\n  \nZwei "x" \'y\'')).toBe(
      '<p>Eins</p><p>Zwei &quot;x&quot; &#39;y&#39;</p>'
    );
  });

  it('round-trips written text', () => {
    const text = 'Erste Zeile\nZweite <Zeile> & mehr';
    expect(htmlTextProjection(paragraphsOf(text))).toEqual({ value: text, html: false });
  });
});
