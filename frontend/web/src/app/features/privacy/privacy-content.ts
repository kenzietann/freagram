import { msg } from '../../core/i18n/i18n.service';

/** Where people write about their data. */
export const PRIVACY_CONTACT = 'contact@freagram.app';

/**
 * One part of the policy: a heading, and paragraphs or a list. Texts are
 * English keys for `t()`; `{email}` becomes PRIVACY_CONTACT.
 */
export interface PrivacySection {
  readonly id: string;
  readonly title: string;
  readonly paragraphs?: readonly string[];
  readonly items?: readonly { readonly term: string; readonly text: string }[];
  readonly after?: readonly string[];
}

/**
 * The privacy policy. Keep it true to the code: what the API stores (see the
 * entities), what stays in the browser, and who else handles anything. A
 * change that matters gets a new PRIVACY_POLICY_VERSION (libs/shared).
 */
export const PRIVACY_POLICY: readonly PrivacySection[] = [
  {
    id: 'who',
    title: msg('Who runs Freagram'),
    paragraphs: [
      msg(
        'Freagram is run by Kenzie Tandera, an individual developer in Japan. For anything about your data, write to {email}.',
      ),
    ],
  },
  {
    id: 'what',
    title: msg('What we keep'),
    items: [
      {
        term: msg('Your account'),
        text: msg(
          'Your name and email address. If you sign up with a password, also your username and a scrambled (hashed) form of the password: we never keep the password itself.',
        ),
      },
      {
        term: msg('Google and GitHub'),
        text: msg(
          'If you sign in with them: your account id there, the email address and name they share, and the address of your profile picture.',
        ),
      },
      {
        term: msg('Your diagrams'),
        text: msg(
          'Your diagrams and folders, their version history, and who you share them with, including the email addresses you invite.',
        ),
      },
      {
        term: msg('Signing in'),
        text: msg(
          'Your sessions and the API keys you create. Only scrambled forms of their secrets are stored.',
        ),
      },
      {
        term: msg('Working together'),
        text: msg(
          'While you are in a shared diagram, the people in it see your name, your cursor and what you select. This is passed on live and not stored.',
        ),
      },
      {
        term: msg('Server logs'),
        text: msg(
          'Each request is logged with its time, the page asked for and the type of browser, and the logs are deleted after 14 days. Your IP address is used for a short time to stop repeated sign-in attempts; it is not written to the logs.',
        ),
      },
    ],
  },
  {
    id: 'browser',
    title: msg('What stays in your browser'),
    paragraphs: [
      msg(
        'Your theme, language and keyboard shortcuts, and the keys you enter for the AI assistant, are kept in your browser, not on our servers.',
      ),
      msg(
        'When you use the AI assistant, your browser sends your request and the diagram straight to the AI provider you chose (such as Anthropic, OpenAI or Google). It never passes through Freagram, and that provider’s own privacy policy applies.',
      ),
    ],
  },
  {
    id: 'why',
    title: msg('Why we use it'),
    paragraphs: [
      msg(
        'To run Freagram: to sign you in, save and show your diagrams, let you share them and work on them together, and send the emails you need (confirming your address, resetting your password, invitations).',
      ),
      msg(
        'To keep Freagram and the people using it safe from abuse and attacks.',
      ),
      msg(
        'We do not sell your data, show ads, or track you. The only analytics are the visit counts from Cloudflare described below, which use no cookies.',
      ),
    ],
  },
  {
    id: 'others',
    title: msg('Who else handles it'),
    items: [
      {
        term: 'Cloudflare',
        text: msg(
          'Carries and protects all traffic to Freagram. It tells us which country a visit comes from; we use that only to choose the language Freagram starts in. It also counts visits and how fast pages load for us (Cloudflare Web Analytics), without cookies and without telling us who you are.',
        ),
      },
      {
        term: 'Resend',
        text: msg(
          'Sends our emails, so it receives your email address and what the email says.',
        ),
      },
      {
        term: msg('Google and GitHub'),
        text: msg('Only when you choose to sign in with them.'),
      },
    ],
    after: [
      msg(
        'Cloudflare and Resend are companies in the United States, so what they handle may be processed outside Japan. Apart from them, we share your data only when the law requires it.',
      ),
    ],
  },
  {
    id: 'keep',
    title: msg('How long we keep it'),
    paragraphs: [
      msg(
        'As long as you have an account. Deleting your account (Settings → Delete account) removes it and the diagrams you own straight away.',
      ),
      msg(
        'A sign-up that is never confirmed is removed when its link expires.',
      ),
    ],
  },
  {
    id: 'rights',
    title: msg('Your choices'),
    paragraphs: [
      msg(
        'In Settings you can change your name, connect or disconnect Google and GitHub, and delete your account at any time.',
      ),
      msg(
        'You can also ask us what we keep about you, to correct it, to stop using it, or to delete it. Write to {email} and we will answer as soon as we can.',
      ),
    ],
  },
  {
    id: 'security',
    title: msg('Keeping it safe'),
    paragraphs: [
      msg(
        'Passwords and secrets are stored only in hashed form, every connection is encrypted (HTTPS), and only the operator can reach the servers. No system is perfectly safe: if something puts your data at risk, we will tell you.',
      ),
    ],
  },
  {
    id: 'changes',
    title: msg('Changes to this policy'),
    paragraphs: [
      msg(
        'If this policy changes, the date at the top changes too. For a change that matters, we will tell you in Freagram before it applies.',
      ),
    ],
  },
];
