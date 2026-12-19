import { describe, expect, it } from 'vitest';
import { MAIL_LOGO_CID, mailBody, mailHtml, type Mail } from '../../src/mail/mailer.js';

const mail: Mail = {
  to: 'lukas@braun.local',
  name: 'Lukas',
  subject: 'Dein genehmigter Urlaub ist storniert',
  text: '08.02.2027 – 12.02.2027 (5 Tage), storniert von Thomas Wagner: „Messe in dieser Woche“',
  link: '/urlaub',
};

describe('mailBody', () => {
  it('schreibt Anrede, Anlass, Zeitraum und Link als Text', () => {
    expect(mailBody(mail, 'http://localhost:5173/')).toBe(
      'Hallo Lukas,\n\nDein genehmigter Urlaub ist storniert.\n08.02.2027 – 12.02.2027 (5 Tage), storniert von Thomas Wagner: „Messe in dieser Woche“\n\nIm Portal ansehen: http://localhost:5173/urlaub\n\nBraun Portal',
    );
  });
});

describe('mailHtml', () => {
  const html = mailHtml(mail, 'http://localhost:5173/');

  it('ist ein vollständiges Dokument mit Logo, Anrede, Anlass und Zeitraum', () => {
    expect(html).toMatch(/^<!DOCTYPE html>/);
    expect(html).toContain('<html lang="de">');
    expect(html).toContain(`src="cid:${MAIL_LOGO_CID}"`);
    expect(html).toContain('alt="Autohaus Braun"');
    expect(html).toContain('Hallo Lukas,');
    expect(html).toContain('Dein genehmigter Urlaub ist storniert');
    expect(html).toContain('08.02.2027 – 12.02.2027 (5 Tage)');
  });

  it('führt mit einem einfachen Link ins Portal, ohne Knopf', () => {
    expect(html).toContain('Im Portal ansehen: <a href="http://localhost:5173/urlaub"');
    expect(html).toContain('>http://localhost:5173/urlaub</a>');
    expect(html).not.toMatch(/<a [^>]*background/);
    expect(html).not.toMatch(/<a [^>]*padding/);
  });

  it('maskiert Namen und Kommentare, damit niemand HTML einschleust', () => {
    const evil = mailHtml(
      { ...mail, name: '<b>Lukas</b>', text: 'Grund: „<script>alert(1)</script> & mehr“', link: '/urlaub?"x' },
      'http://localhost:5173',
    );
    expect(evil).not.toContain('<script>');
    expect(evil).not.toContain('<b>Lukas</b>');
    expect(evil).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp; mehr');
    expect(evil).toContain('href="http://localhost:5173/urlaub?&quot;x"');
  });
});
