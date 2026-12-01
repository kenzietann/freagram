import { type Page, expect, test } from '@playwright/test';
import { newIdentity, signIn } from './support/auth';
import {
  boxOf,
  createFromTemplate,
  drawing,
  expectSaved,
  renderSource,
  source,
} from './support/editor';

/**
 * A diagram much larger than anybody draws by hand — the kind an agent or a
 * script generates. The editor has to stay usable with one on screen:
 * typing must not wait for the drawing, and the canvas tools must work.
 */

const STEPS = 300;

/**
 * A flowchart of `steps` steps in groups of ten: a chain, a decision every
 * fifth step, and a link back from the end of each group to its beginning.
 */
function aLargeFlowchart(steps: number): string {
  const lines = ['flowchart TD'];
  for (let at = 0; at < steps; at += 10) {
    lines.push(`  subgraph group${at / 10}[Stage ${at / 10 + 1}]`);
    for (let step = at; step < Math.min(at + 10, steps); step++) {
      lines.push(
        step % 5 === 2
          ? `    n${step}{Check ${step}}`
          : `    n${step}[Step ${step}]`,
      );
    }
    lines.push('  end');
  }
  for (let step = 0; step < steps - 1; step++) {
    lines.push(
      step % 5 === 2
        ? `  n${step} -->|yes| n${step + 1}`
        : `  n${step} --> n${step + 1}`,
    );
    if (step % 5 === 2 && step + 4 < steps) {
      lines.push(`  n${step} -.->|no| n${step + 4}`);
    }
    if (step % 10 === 9) lines.push(`  n${step} --> n${step - 9}`);
  }
  return `${lines.join('\n')}\n`;
}

/** How long the page's main thread was blocked, at worst, while `act` ran. */
async function longestBlock(
  page: Page,
  act: () => Promise<void>,
): Promise<number> {
  await page.evaluate(() => {
    const state = { worst: 0, last: performance.now(), stop: false };
    (window as unknown as { __beat: typeof state }).__beat = state;
    const beat = () => {
      const now = performance.now();
      state.worst = Math.max(state.worst, now - state.last);
      state.last = now;
      if (!state.stop) setTimeout(beat, 10);
    };
    setTimeout(beat, 10);
  });
  await act();
  return page.evaluate(() => {
    const state = (
      window as unknown as { __beat: { worst: number; stop: boolean } }
    ).__beat;
    state.stop = true;
    return Math.round(state.worst);
  });
}

/**
 * Clicks a node of the drawing that is in view and not under one of the
 * canvas's own controls. (The diagram is far larger than the window: most
 * of it is not.)
 */
async function clickANodeInView(page: Page): Promise<void> {
  const point = await page.evaluate(async () => {
    // The view may still be gliding to where it was sent.
    await Promise.all(
      document
        .getAnimations()
        .filter(
          (animation) =>
            animation.effect?.getComputedTiming().iterations !== Infinity,
        )
        .map((animation) => animation.finished.catch(() => undefined)),
    );
    const view = document
      .querySelector('fg-diagram-canvas .viewport')
      ?.getBoundingClientRect();
    if (!view) return null;
    for (const node of document.querySelectorAll(
      'fg-diagram-canvas .surface svg g.node',
    )) {
      const box = node.getBoundingClientRect();
      const x = box.left + box.width / 2;
      const y = box.top + box.height / 2;
      if (x < view.left || x > view.right || y < view.top || y > view.bottom)
        continue;
      const top = document.elementFromPoint(x, y);
      if (top && (node.contains(top) || top.closest('fg-visual-layer')))
        return { x, y };
    }
    return null;
  });
  if (!point) throw new Error('no node of the drawing is in view');
  await page.mouse.click(point.x, point.y);
}

test.describe('a very large diagram', () => {
  // Drawing three hundred steps takes Mermaid a while; that is the point.
  test.setTimeout(120_000);

  test('is drawn, and the editor stays usable with it on screen', async ({
    page,
  }) => {
    await signIn(page, newIdentity());
    await createFromTemplate(page, 'Flowchart');

    // Drawing it holds the page up for a moment: Mermaid works where the
    // page does. How long, on this machine, is what typing is compared to.
    let outcome: string | null = 'not tried';
    const drawing300 = await longestBlock(page, async () => {
      outcome = await renderSource(page, aLargeFlowchart(STEPS), 60_000);
    });
    expect(outcome).toBeNull();
    await expect(drawing(page).locator('g.node')).toHaveCount(STEPS);

    // Fitted, it is all in view, however long it is.
    const view = page.locator('fg-diagram-canvas .viewport');
    const frame = await boxOf(view);
    const shown = await boxOf(drawing(page));
    expect(shown.y).toBeGreaterThanOrEqual(frame.y);
    expect(shown.y + shown.height).toBeLessThanOrEqual(frame.y + frame.height);

    // Typing a line into it, a word at a time with a pause after each —
    // long enough for a small diagram to be drawn again in every pause.
    // This one is not: nothing holds the keys up.
    await source(page).press('ControlOrMeta+End');
    const typing = await longestBlock(page, async () => {
      for (const word of [
        '  n299',
        ' -->',
        ' last[The',
        ' very',
        ' last',
        ' step]',
      ]) {
        await page.keyboard.type(word, { delay: 30 });
        // The pause is the test: a person thinking between two words.
        // eslint-disable-next-line playwright/no-wait-for-timeout
        await page.waitForTimeout(400);
      }
    });
    expect(typing).toBeLessThan(Math.max(150, drawing300 / 2));

    // What was typed is drawn once the typing has stopped.
    await expect(
      drawing(page).locator('g.node', { hasText: 'The very last step' }),
    ).toBeVisible({ timeout: 60_000 });
    await expect(drawing(page).locator('g.node')).toHaveCount(STEPS + 1);

    // The canvas tools work on it: a step picked, deleted, and back again.
    await page.getByRole('button', { name: 'Actual size, 1:1' }).click();
    await clickANodeInView(page);
    await expect(
      page.getByRole('toolbar', { name: 'Edit the diagram' }),
    ).toContainText('Node');
    await page.keyboard.press('Delete');
    await expect(drawing(page).locator('g.node')).toHaveCount(STEPS, {
      timeout: 60_000,
    });
    await page.keyboard.press('ControlOrMeta+z');
    await expect(drawing(page).locator('g.node')).toHaveCount(STEPS + 1, {
      timeout: 60_000,
    });

    await expectSaved(page);
  });
});
