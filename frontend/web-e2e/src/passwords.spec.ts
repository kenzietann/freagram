import { type Page, expect, test } from '@playwright/test';
import { agreeAndContinue, answerConsent, newIdentity } from './support/auth';
import { linkMailedTo, mailTo } from './support/mail';

/** A made-up person who signs up with a password. */
function newPerson() {
  const { sub, email, name } = newIdentity('Grace Hopper');
  return {
    username: sub.replace('sub-', 'grace_'),
    email,
    name,
    password: `pw-${sub}-test`,
  };
}

async function signUp(page: Page, person: ReturnType<typeof newPerson>) {
  await page.goto('/signup');
  await page.getByLabel('Name', { exact: true }).fill(person.name);
  await page.getByLabel('Username', { exact: true }).fill(person.username);
  await page.getByLabel('Email', { exact: true }).fill(person.email);
  await page.getByLabel('Password', { exact: true }).fill(person.password);
  await page.getByRole('checkbox', { name: /privacy policy/ }).check();
  await page.getByRole('button', { name: 'Create account' }).click();
}

/** Signs up, then follows the link that was mailed: the account is made. */
async function signUpAndConfirm(
  page: Page,
  person: ReturnType<typeof newPerson>,
) {
  await signUp(page, person);
  await expect(page.getByText('Check your inbox')).toBeVisible();
  await page.goto(await linkMailedTo(person.email, /Confirm your email/));
  await confirmWith(page, person.password);
  await expect(
    page.getByRole('button', { name: `Account menu for ${person.name}` }),
  ).toBeVisible();
}

/** On the page the mailed link opens: the password chosen at sign-up. */
async function confirmWith(page: Page, password: string) {
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page
    .getByRole('main')
    .getByRole('button', { name: 'Create account' })
    .click();
}

async function signOut(page: Page, name: string) {
  await page.getByRole('button', { name: `Account menu for ${name}` }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  // Signing out loads the front page afresh.
  await expect(
    page.getByRole('heading', { level: 1, name: /Write a diagram/ }),
  ).toBeVisible();
}

async function signInWithPassword(
  page: Page,
  identifier: string,
  password: string,
) {
  await page.goto('/login');
  await page.getByLabel('Username or email').fill(identifier);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

test.describe('username or email, and a password', () => {
  test('sign up, sign out, and sign in again with either name', async ({
    page,
  }) => {
    const grace = newPerson();
    await signUpAndConfirm(page, grace);
    await expect(
      page.getByRole('button', { name: `Account menu for ${grace.name}` }),
    ).toBeVisible();
    await expect(
      page.getByRole('heading', { level: 1, name: 'All diagrams' }),
    ).toBeVisible();

    await signOut(page, grace.name);
    await expect(
      page.getByRole('heading', { level: 1, name: /Write a diagram/ }),
    ).toBeVisible();

    await signInWithPassword(
      page,
      grace.username.toUpperCase(),
      grace.password,
    );
    await expect(
      page.getByRole('button', { name: `Account menu for ${grace.name}` }),
    ).toBeVisible();
    await signOut(page, grace.name);

    await signInWithPassword(page, grace.email, grace.password);
    await expect(
      page.getByRole('button', { name: `Account menu for ${grace.name}` }),
    ).toBeVisible();
  });

  test('says so when the password is wrong, or the name is taken', async ({
    page,
  }) => {
    const grace = newPerson();
    await signUpAndConfirm(page, grace);
    await signOut(page, grace.name);

    await signInWithPassword(page, grace.username, 'not the password');
    await expect(page.locator('form').getByRole('alert')).toHaveText(
      'That username or email and password do not match.',
    );
    await expect(page).toHaveURL(/\/login$/);

    await signUp(page, { ...newPerson(), username: grace.username });
    await expect(page.locator('form').getByRole('alert')).toHaveText(
      'This username is taken. Try another one.',
    );
  });

  test('a sign-up makes nothing until its email link is followed', async ({
    page,
  }) => {
    const grace = newPerson();
    await signUp(page, grace);
    await expect(page.getByText('Check your inbox')).toBeVisible();

    // No account yet: signing in says to confirm first.
    await signInWithPassword(page, grace.username, grace.password);
    await expect(page.locator('form').getByRole('alert')).toHaveText(
      'Confirm your email address first: follow the link we sent when you signed up.',
    );

    // The link makes the account, once.
    const link = await linkMailedTo(grace.email, /Confirm your email/);
    await page.goto(link);
    // Only with the password chosen at sign-up.
    await confirmWith(page, 'somebody else’s guess');
    await expect(page.locator('main').getByRole('alert')).toContainText(
      'not the password you chose',
    );
    await confirmWith(page, grace.password);
    await expect(
      page.getByRole('button', { name: `Account menu for ${grace.name}` }),
    ).toBeVisible();
    await signOut(page, grace.name);
    await page.goto(link);
    await confirmWith(page, grace.password);
    await expect(page.locator('main').getByRole('alert')).toContainText(
      'expired or was already used',
    );
  });

  test('signing up under somebody else’s address gives nobody anything', async ({
    page,
  }) => {
    // Somebody signs up with Ada's address: the link goes to Ada.
    const ada = newIdentity();
    const squatter = { ...newPerson(), email: ada.email };
    await signUp(page, squatter);

    // Ada signs in with Google and has her account; the squatter has none.
    await page.goto('/login');
    await page.getByRole('link', { name: 'Continue with Google' }).click();
    await answerConsent(page, ada);
    await agreeAndContinue(page, ada);
    await expect(
      page.getByRole('button', { name: `Account menu for ${ada.name}` }),
    ).toBeVisible();
    await signOut(page, ada.name);
    await signInWithPassword(page, squatter.username, squatter.password);
    await expect(page).toHaveURL(/\/login$/);
  });

  test('a forgotten password is reset from a mailed link, signing out the rest', async ({
    page,
    browser,
  }) => {
    const grace = newPerson();
    await signUpAndConfirm(page, grace);
    // Another browser still signed in as Grace.
    const other = await browser.newContext();
    const elsewhere = await other.newPage();
    await signInWithPassword(elsewhere, grace.email, grace.password);
    await expect(
      elsewhere.getByRole('button', { name: `Account menu for ${grace.name}` }),
    ).toBeVisible();
    await signOut(page, grace.name);

    await page.goto('/login');
    await page.getByRole('link', { name: 'Forgot your password?' }).click();
    await page.getByLabel('Email', { exact: true }).fill(grace.email);
    await page.getByRole('button', { name: 'Send the link' }).click();
    await expect(page.getByText('Check your inbox')).toBeVisible();
    // The same answer for an address nobody has: nothing is mailed there.
    await page.goto('/forgot-password');
    await page
      .getByLabel('Email', { exact: true })
      .fill(`nobody-${grace.email}`);
    await page.getByRole('button', { name: 'Send the link' }).click();
    await expect(page.getByText('Check your inbox')).toBeVisible();
    expect(await mailTo(`nobody-${grace.email}`)).toEqual([]);

    await page.goto(await linkMailedTo(grace.email, /Reset your/));
    await page.getByLabel('New password').fill('a brand new password');
    await page.getByRole('button', { name: 'Save and sign in' }).click();
    await expect(
      page.getByRole('button', { name: `Account menu for ${grace.name}` }),
    ).toBeVisible();

    // The other browser was signed out.
    await elsewhere.goto('/settings');
    await expect(elsewhere).toHaveURL(/\/login/);
    await other.close();
  });

  test('a password is changed in Settings, and a first one set after Google', async ({
    page,
  }) => {
    const grace = newPerson();
    await signUpAndConfirm(page, grace);
    await page.goto('/settings/password');
    await page.getByLabel('Current password').fill('not it');
    await page.getByLabel('New password').fill('changed password');
    await page.getByRole('button', { name: 'Change password' }).click();
    await expect(page.locator('form').getByRole('alert')).toHaveText(
      'The current password is not right.',
    );
    await page.getByLabel('Current password').fill(grace.password);
    await page.getByRole('button', { name: 'Change password' }).click();
    await expect(page.getByText('Password changed.')).toBeVisible();
    await signOut(page, grace.name);
    await signInWithPassword(page, grace.username, 'changed password');
    await expect(
      page.getByRole('button', { name: `Account menu for ${grace.name}` }),
    ).toBeVisible();
    await signOut(page, grace.name);

    // Somebody who signed up with Google sets a first password.
    const ada = newIdentity();
    await page.goto('/login');
    await page.getByRole('link', { name: 'Continue with Google' }).click();
    await answerConsent(page, ada);
    await agreeAndContinue(page, ada);
    await page.goto('/settings/password');
    await expect(
      page.getByRole('heading', { name: 'Set a password' }),
    ).toBeVisible();
    await page.getByLabel('New password').fill('ada first password');
    await page.getByRole('button', { name: 'Set password' }).click();
    await expect(page.getByText('Password set.')).toBeVisible();
    await signOut(page, ada.name);
    await signInWithPassword(page, ada.email, 'ada first password');
    await expect(
      page.getByRole('button', { name: `Account menu for ${ada.name}` }),
    ).toBeVisible();
  });
});
