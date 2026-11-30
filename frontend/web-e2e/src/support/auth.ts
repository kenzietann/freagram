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

/** Full sign-in through the UI, exactly as a person would do it. */
export async function signIn(
  page: Page,
  identity: TestIdentity,
  provider: keyof typeof LABELS = 'google',
): Promise<void> {
  await page.goto('/login');
  await page
    .getByRole('link', { name: `Continue with ${LABELS[provider]}` })
    .click();
  await answerConsent(page, identity);
  await expect(
    page.getByRole('button', { name: `Account menu for ${identity.name}` }),
  ).toBeVisible();
}
