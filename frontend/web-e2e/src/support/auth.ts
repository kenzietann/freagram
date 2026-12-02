import { randomUUID } from 'node:crypto';
import { type Page, expect } from '@playwright/test';

export interface TestIdentity {
  /** Stable account id at the (mock) provider. */
  sub: string;
  email: string;
  name: string;
  verified?: boolean;
}

/** A fresh person per test, so tests never see each other's data. */
export function newIdentity(name = 'Ada Lovelace'): TestIdentity {
  const id = randomUUID().slice(0, 8);
  return { sub: `sub-${id}`, email: `user-${id}@example.com`, name };
}

const LABELS = { google: 'Google', github: 'GitHub' } as const;

/**
 * On the mock provider's consent screen: choose who to be, then approve or
 * deny — the part a real user does at Google or GitHub.
 */
export async function answerConsent(
  page: Page,
  identity: TestIdentity,
  decision: 'approve' | 'deny' = 'approve',
): Promise<void> {
  await expect(page).toHaveTitle(/^Mock (google|github) sign-in$/);
  await page.getByLabel('Account id').fill(identity.sub);
  await page.getByLabel('Email', { exact: true }).fill(identity.email);
  await page.getByLabel('Name').fill(identity.name);
  await page
    .getByLabel('Email verified')
    .setChecked(identity.verified !== false);
  await page
    .getByRole('button', { name: decision === 'approve' ? 'Approve' : 'Deny' })
    .click();
}

/**
 * A first Google or GitHub sign-in from the sign-in page comes back to the
 * sign-up page's privacy box: tick it and go through the provider again.
 */
export async function agreeAndContinue(
  page: Page,
  identity: TestIdentity,
  provider: keyof typeof LABELS = 'google',
): Promise<void> {
  await expect(page).toHaveURL(/\/signup\?error=privacy_required/);
  await page.getByRole('checkbox', { name: /privacy policy/ }).check();
  await page
    .getByRole('link', { name: `Continue with ${LABELS[provider]}` })
    .click();
  await answerConsent(page, identity);
}

/** Full sign-in through the UI, exactly as a person would do it. */
export async function signIn(
  page: Page,
  identity: TestIdentity,
  provider: keyof typeof LABELS = 'google',
): Promise<void> {
  // New or not, through the sign-up page and its privacy policy box: a
  // first Google or GitHub sign-in makes an account only from there.
  await page.goto('/signup');
  await page.getByRole('checkbox', { name: /privacy policy/ }).check();
  await page
    .getByRole('link', { name: `Continue with ${LABELS[provider]}` })
    .click();
  await answerConsent(page, identity);
  await expect(
    page.getByRole('button', { name: `Account menu for ${identity.name}` }),
  ).toBeVisible();
}
