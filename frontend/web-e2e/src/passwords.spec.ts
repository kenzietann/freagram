import { type Page, expect, test } from '@playwright/test';
import { answerConsent, newIdentity } from './support/auth';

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
  await page.getByRole('button', { name: 'Create account' }).click();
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
    await signUp(page, grace);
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
    await signUp(page, grace);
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

  test('the owner of an address takes over an account signed up under it', async ({
    page,
  }) => {
    // Somebody signs up with a password, using Ada's address.
    const ada = newIdentity();
    const squatter = { ...newPerson(), email: ada.email };
    await signUp(page, squatter);
    await signOut(page, squatter.name);

    // Ada signs in with Google, which has verified the address.
    await page.goto('/login');
    await page.getByRole('link', { name: 'Continue with Google' }).click();
    await answerConsent(page, ada);
    await expect(
      page.getByRole('button', { name: /^Account menu for/ }),
    ).toBeVisible();
    await signOut(page, squatter.name);

    // The password set by somebody else no longer opens the account.
    await signInWithPassword(page, squatter.username, squatter.password);
    await expect(page.locator('form').getByRole('alert')).toHaveText(
      'That username or email and password do not match.',
    );
  });
});
