// Versand von E-Mails. Lokal landen sie im Postfach Mailpit (http://localhost:8025);
// für Produktion ist der Dienst noch nicht gewählt, bis dahin wird nur protokolliert.
// Jede Mail geht als HTML und als Text raus; das Logo hängt eingebettet an (cid), damit es ohne
// Nachladen aus dem Netz erscheint.

import { readFile } from 'node:fs/promises';

/** Content-ID des eingebetteten Logos, auf die das HTML mit `cid:` verweist. */
export const MAIL_LOGO_CID = 'logo-autohaus-braun';
// Logo der Marke, links und rechts ohne transparenten Rand zugeschnitten, damit es bündig mit dem Text steht.
const LOGO_FILE = new URL('./logo-autohaus-braun.png', import.meta.url);

export interface Mail {
  to: string;
  /** Vorname für die Anrede. */
  name: string;
  subject: string;
  text: string;
  /** Seite im Portal, z. B. '/antraege'. */
  link: string;
}

export interface Mailer {
  send(mail: Mail): Promise<void>;
}

/** Fertiger Text der Mail mit Anrede und Link ins Portal. */
export function mailBody(mail: Mail, appUrl: string): string {
  return `Hallo ${mail.name},\n\n${mail.subject}.\n${mail.text}\n\nIm Portal ansehen: ${portalUrl(mail, appUrl)}\n\nBraun Portal`;
}

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const portalUrl = (mail: Mail, appUrl: string) => `${appUrl.replace(/\/$/, '')}${mail.link}`;

// Markenblau wie im Portal (helles Design). Mailprogramme verstehen nur Tabellen und
// Stile direkt am Element, daher kein <style>-Block und kein Flexbox.
const BLUE = '#001e50';
const FONT = "font-family:Figtree,'Helvetica Neue',Helvetica,Arial,sans-serif";

/** HTML-Fassung der Mail: Logo, Anlass als Überschrift, Zeitraum hervorgehoben, Link ins Portal (bewusst kein Knopf). */
export function mailHtml(mail: Mail, appUrl: string): string {
  const url = escapeHtml(portalUrl(mail, appUrl));
  const subject = escapeHtml(mail.subject);
  return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>${subject}</title>
</head>
<body style="margin:0;padding:0;background:#f2f4f7;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f4f7;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;border:1px solid #e3e7ed;">
<tr><td style="padding:28px 32px 20px;border-bottom:1px solid #e3e7ed;">
<img src="cid:${MAIL_LOGO_CID}" width="150" height="57" alt="Autohaus Braun" style="display:block;border:0;width:150px;height:auto;">
</td></tr>
<tr><td style="padding:28px 32px 8px;${FONT};color:#1a1f29;">
<p style="margin:0 0 16px;font-size:15px;line-height:22px;color:#4a5263;">Hallo ${escapeHtml(mail.name)},</p>
<h1 style="margin:0 0 16px;font-size:21px;line-height:28px;font-weight:700;color:${BLUE};">${subject}</h1>
<p style="margin:0;padding:14px 16px;background:#f2f4f7;border-left:3px solid ${BLUE};border-radius:6px;font-size:15px;line-height:22px;color:#1a1f29;">${escapeHtml(mail.text)}</p>
</td></tr>
<tr><td style="padding:20px 32px 32px;${FONT};font-size:15px;line-height:22px;color:#4a5263;">
Im Portal ansehen: <a href="${url}" style="color:${BLUE};text-decoration:underline;word-break:break-all;">${url}</a>
</td></tr>
</table>
<p style="margin:16px 0 0;${FONT};font-size:12px;line-height:18px;color:#7a8394;">Braun Portal · Autohaus Braun, Wildberg<br>Diese Mail wurde automatisch verschickt.</p>
</td></tr>
</table>
</body>
</html>`;
}

/** Schickt über die HTTP-Schnittstelle von Mailpit (nur lokal). */
export function createMailpitMailer(options: { url: string; from: string; appUrl: string }): Mailer {
  return {
    async send(mail) {
      const logo = await readFile(LOGO_FILE);
      const response = await fetch(`${options.url.replace(/\/$/, '')}/api/v1/send`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          From: { Email: options.from, Name: 'Braun Portal' },
          To: [{ Email: mail.to, Name: mail.name }],
          Subject: mail.subject,
          Text: mailBody(mail, options.appUrl),
          HTML: mailHtml(mail, options.appUrl),
          Attachments: [
            { Content: logo.toString('base64'), Filename: 'logo-autohaus-braun.png', ContentType: 'image/png', ContentID: MAIL_LOGO_CID },
          ],
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) throw new Error(`Mailpit antwortet mit ${response.status}.`);
    },
  };
}

/** Solange kein Mailversand eingerichtet ist: nichts senden, nur vermerken. */
export function createLogMailer(): Mailer {
  return {
    async send(mail) {
      console.info(`Mail nicht versendet (kein Mailversand eingerichtet): "${mail.subject}"`);
    },
  };
}
