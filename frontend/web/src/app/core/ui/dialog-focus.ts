/**
 * Where keyboard focus should go when a dialog closes.
 *
 * By default a dialog returns focus to whatever had it when the dialog
 * opened. For a dialog opened from a menu item that element is gone by then
 * (the menu has closed), and focus would be dropped on the page body — a
 * keyboard user would have to start again from the top. In that case the
 * button that opened the menu is the right place to return to.
 */
export function focusOrigin(): HTMLElement | boolean {
  const active = document.activeElement;
  if (active instanceof HTMLElement && active.closest('.cdk-menu')) {
    const trigger = document.querySelector<HTMLElement>(
      '.cdk-menu-trigger[aria-expanded="true"]',
    );
    if (trigger) return trigger;
  }
  return true;
}
