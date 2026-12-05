/** The emails Freagram sends. Plain words, one link, no tracking. */

export interface Email {
  subject: string;
  html: string;
  text: string;
}

function escape(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** One sheet: a heading, a few lines, one button, and the link spelled out. */
function sheet(
  heading: string,
  lines: string[],
  action: { label: string; url: string },
  footer: string,
): string {
  const paragraphs = lines
    .map(
      (line) =>
        `<p style="margin:0 0 16px;font-size:15px;line-height:1.5;color:#0c1440">${escape(line)}</p>`,
    )
    .join('');
  return `<!doctype html><html><body style="margin:0;padding:32px 16px;background:#eef1f9;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#f8fafe;border:2px solid #1e33cc">
<tr><td style="padding:12px 24px;border-bottom:2px solid #1e33cc;font-size:13px;font-weight:700;letter-spacing:0.08em;color:#1e33cc">FREAGRAM</td></tr>
<tr><td style="padding:28px 24px 8px">
<h1 style="margin:0 0 16px;font-size:24px;line-height:1.2;color:#1e33cc">${escape(heading)}</h1>
${paragraphs}
<p style="margin:24px 0"><a href="${escape(action.url)}" style="display:inline-block;padding:12px 20px;background:#1e33cc;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none">${escape(action.label)}</a></p>
<p style="margin:0 0 24px;font-size:13px;line-height:1.5;color:#46507a">Or open this address: <a href="${escape(action.url)}" style="color:#1e33cc;word-break:break-all">${escape(action.url)}</a></p>
</td></tr>
<tr><td style="padding:12px 24px;border-top:1px solid #c9d0ec;font-size:12px;line-height:1.5;color:#46507a">${escape(footer)}</td></tr>
</table></td></tr></table></body></html>`;
}

function plain(
  heading: string,
  lines: string[],
  url: string,
  footer: string,
): string {
  return [heading, '', ...lines, '', url, '', footer, ''].join('\n');
}

export function passwordResetEmail(url: string): Email {
  const heading = 'Reset your password';
  const lines = [
    'Somebody asked to reset the password of the Freagram account with this address. If it was you, choose a new password with the link below. It works once, within an hour.',
  ];
  const footer =
    'If you did not ask for this, ignore this email: your password stays as it is.';
  return {
    subject: 'Reset your Freagram password',
    html: sheet(
      heading,
      lines,
      { label: 'Choose a new password', url },
      footer,
    ),
    text: plain(heading, lines, url, footer),
  };
}

export function verifyEmail(url: string): Email {
  const heading = 'Confirm your email address';
  const lines = [
    'Confirm that this address is yours, so that diagrams shared with it reach your Freagram account. The link works for two days.',
  ];
  const footer = 'If you did not create a Freagram account, ignore this email.';
  return {
    subject: 'Confirm your email address for Freagram',
    html: sheet(heading, lines, { label: 'Confirm my address', url }, footer),
    text: plain(heading, lines, url, footer),
  };
}

/** Shortens what someone typed, so it cannot fill an email with a message. */
function clip(value: string, max: number): string {
  const flat = value.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

/**
 * The name and the title are typed by the person who shares, so they stay
 * out of the subject, are kept short, and the email says who wrote them.
 */
export function invitationEmail(options: {
  inviter: string;
  title: string;
  role: 'viewer' | 'commenter' | 'editor';
  url: string;
  hasAccount: boolean;
}): Email {
  const inviter = clip(options.inviter, 60) || 'Someone';
  const title = clip(options.title, 80) || 'Untitled';
  const can = {
    viewer: 'view',
    commenter: 'view and comment on',
    editor: 'view and edit',
  }[options.role];
  const heading = 'A diagram was shared with you';
  const lines = [
    `${inviter} shared the diagram “${title}” with you on Freagram. You can ${can} it.`,
    options.hasAccount
      ? 'It is under “Shared with me” in your diagrams.'
      : 'Sign in or create a free account with this email address, and it will be under “Shared with me”.',
    'The name and the title above were written by the person who shared the diagram, not by Freagram. Freagram never asks for your password or payment by email.',
  ];
  const footer =
    'You get this email because somebody typed this address into Freagram. Freagram sends no other email about it.';
  return {
    subject: 'A diagram was shared with you on Freagram',
    html: sheet(
      heading,
      lines,
      { label: 'Open the diagram', url: options.url },
      footer,
    ),
    text: plain(heading, lines, options.url, footer),
  };
}

export function confirmSignupEmail(url: string, hours: number): Email {
  const heading = 'Confirm your email to create your account';
  const lines = [
    'Somebody signed up for Freagram with this address. If it was you, open the link below and type the password you chose: your account is made.',
    `The link works for ${hours} ${hours === 1 ? 'hour' : 'hours'}. After that the sign-up is forgotten, and nothing about it is kept.`,
  ];
  const footer =
    'If you did not sign up, ignore this email: no account is made.';
  return {
    subject: 'Confirm your email to create your Freagram account',
    html: sheet(
      heading,
      lines,
      { label: 'Confirm and create my account', url },
      footer,
    ),
    text: plain(heading, lines, url, footer),
  };
}

/** For an address that tried to sign up but has an account already. */
export function accountExistsEmail(signInUrl: string, resetUrl: string): Email {
  const heading = 'You already have an account';
  const lines = [
    'Somebody tried to sign up for Freagram with this address, but it already has an account. If it was you, sign in with the link below.',
    `Forgot your password? Choose a new one here: ${resetUrl}`,
  ];
  const footer =
    'If you did not try to sign up, ignore this email: nothing has changed.';
  return {
    subject: 'You already have a Freagram account',
    html: sheet(heading, lines, { label: 'Sign in', url: signInUrl }, footer),
    text: plain(heading, lines, signInUrl, footer),
  };
}

/**
 * Somebody named the person in a comment. Who and where, never what: the
 * comment's words are not repeated outside Freagram.
 */
export function mentionEmail(options: {
  author: string;
  title: string;
  url: string;
}): Email {
  const author = clip(options.author, 60) || 'Someone';
  const title = clip(options.title, 80) || 'Untitled';
  const heading = 'You were mentioned in a comment';
  const lines = [
    `${author} mentioned you in a comment on the diagram “${title}” on Freagram.`,
    'Open the diagram to read it and reply.',
    'The name and the title above were written by people using Freagram, not by Freagram. Freagram never asks for your password or payment by email.',
  ];
  const footer =
    'You get this email because somebody mentioned you in a comment on a diagram you can open. Freagram sends at most one such email about a diagram every ten minutes.';
  return {
    subject: 'You were mentioned in a comment on Freagram',
    html: sheet(
      heading,
      lines,
      { label: 'Open the comment', url: options.url },
      footer,
    ),
    text: plain(heading, lines, options.url, footer),
  };
}
