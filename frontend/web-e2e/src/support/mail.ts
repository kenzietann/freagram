import { expect } from '@playwright/test';
import { MOCK_OAUTH_URL } from './environment';

/** An email the API "sent": the mock server keeps them instead of sending. */
export interface SentEmail {
  to: string[];
  subject: string;
  text: string;
}

/** Everything mailed to an address so far, oldest first. */
export async function mailTo(address: string): Promise<SentEmail[]> {
  const response = await fetch(
    `${MOCK_OAUTH_URL}/resend/emails?to=${encodeURIComponent(address)}`,
  );
  return (await response.json()) as SentEmail[];
}

/** The link in the newest email to an address, waiting for it to arrive. */
export async function linkMailedTo(
  address: string,
  subject: RegExp,
): Promise<string> {
  let link = '';
  await expect
    .poll(async () => {
      const mail = (await mailTo(address)).filter((email) =>
        subject.test(email.subject),
      );
      link =
        /https?:\/\/\S+token=[\w-]+/.exec(mail.at(-1)?.text ?? '')?.[0] ?? '';
      return link;
    })
    .not.toBe('');
  // (The mail points at the app's own address; the test opens it there.)
  return new URL(link).pathname + new URL(link).search;
}
