// The sign-in link email: subject, plain text and HTML. Files starting with "_" are not Vercel functions.
// Edit the wording here. Accessibility: a real <title> and lang, plain layout tables marked
// role="presentation", a descriptive link (never "click here"), 4.5:1+ contrast, and a plain-text version.

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/**
 * @param {{ link: string, email: string, facilitator: boolean }} opts
 * @returns {{ subject: string, text: string, html: string }}
 */
export function signInEmail({ link, email, facilitator }) {
  const subject = facilitator
    ? 'Your facilitator sign-in link for the Facilitation Design Canvas'
    : 'Your sign-in link for the Facilitation Design Canvas';
  const intro = facilitator
    ? 'Use the link below to sign in as a facilitator and host workshops.'
    : 'Use the link below to sign in. Your canvases save online and open on any device.';
  const button = facilitator ? 'Sign in to host workshops' : 'Sign in to the Facilitation Design Canvas';
  const note = 'The link works once, on the device where you asked for it.';
  const ignore = `We sent this to ${email} because someone asked to sign in with this address. If it was not you, you can ignore this email.`;

  const text = [
    'Hi,',
    '',
    intro,
    '',
    `${button}:`,
    link,
    '',
    note,
    '',
    ignore,
    '',
    'Women Facilitating',
    'canvas.womenfacilitating.com',
  ].join('\n');

  const href = escapeHtml(link);
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background:#e9ecf7;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#e9ecf7;">
<tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fffef7;border-radius:12px;">
<tr><td style="padding:32px 28px;font-family:Arial,Helvetica,sans-serif;font-size:17px;line-height:1.6;color:#252a5c;">
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.3;color:#161b42;">Facilitation Design Canvas</h1>
<p style="margin:0 0 16px;">Hi,</p>
<p style="margin:0 0 24px;">${escapeHtml(intro)}</p>
<p style="margin:0 0 24px;"><a href="${href}" style="display:inline-block;padding:14px 24px;background:#252a5c;color:#ffffff;font-weight:bold;text-decoration:none;border-radius:8px;">${escapeHtml(button)}</a></p>
<p style="margin:0 0 8px;">If the button does not work, copy this link into your browser:</p>
<p style="margin:0 0 24px;word-break:break-all;"><a href="${href}" style="color:#3e52a3;">${href}</a></p>
<p style="margin:0 0 16px;">${escapeHtml(note)}</p>
<p style="margin:0 0 24px;font-size:15px;color:#3b4270;">${escapeHtml(ignore)}</p>
<p style="margin:0;font-size:15px;color:#3b4270;">Women Facilitating<br><a href="https://canvas.womenfacilitating.com" style="color:#3e52a3;">canvas.womenfacilitating.com</a></p>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;

  return { subject, text, html };
}
