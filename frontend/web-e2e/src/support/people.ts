import type { Browser, BrowserContext, Page } from '@playwright/test';
import { type TestIdentity, newIdentity, signIn } from './auth';
import { APP_URL } from './environment';

export interface Person {
  identity: TestIdentity;
  context: BrowserContext;
  page: Page;
}

/** A separate browser (own cookies), for tests with more than one person. */
export async function newVisitor(browser: Browser): Promise<{
  context: BrowserContext;
  page: Page;
}> {
  const context = await browser.newContext({ baseURL: APP_URL });
  return { context, page: await context.newPage() };
}

/** A second person, signed in, in a browser of their own. */
export async function newPerson(
  browser: Browser,
  name: string,
): Promise<Person> {
  const { context, page } = await newVisitor(browser);
  const identity = newIdentity(name);
  await signIn(page, identity);
  return { identity, context, page };
}
