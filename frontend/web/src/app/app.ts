import {
  ChangeDetectionStrategy,
  Component,
  HostListener,
  inject,
} from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { AuthService } from './core/auth/auth.service';
import { ThemeService } from './core/theme/theme.service';
import {
  type Command,
  CommandPalette,
  CommandRegistry,
} from './core/ui/command-palette';
import { ToastHost } from './core/ui/toast';
import { SHEETS } from './layout/sheets';
import { msg } from './core/i18n/i18n.service';
import { Shortcuts, isTyping } from './core/shortcuts/shortcuts';
import { ShortcutsDialogService } from './core/shortcuts/shortcuts-dialog.service';

@Component({
  selector: 'fg-root',
  imports: [RouterOutlet, ToastHost],
  template: `
    <router-outlet />
    <fg-toast-host />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class App {
  private readonly palette = inject(CommandPalette);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  private readonly theme = inject(ThemeService);
  private readonly shortcuts = inject(Shortcuts);
  private readonly shortcutsDialog = inject(ShortcutsDialogService);

  constructor() {
    inject(CommandRegistry).provide(() => this.commands());
  }

  /** Ctrl/⌘ + K opens the command palette, wherever the focus is. */
  @HostListener('document:keydown', ['$event'])
  protected onKeyDown(event: KeyboardEvent): void {
    this.palette.handleKey(event);
    if (
      !event.defaultPrevented &&
      !isTyping(event) &&
      this.shortcuts.is(event, 'help')
    ) {
      event.preventDefault();
      void this.shortcutsDialog.toggle();
    }
  }

  /** What can be done on every page. */
  private commands(): Command[] {
    const go = (label: string, url: string, sheet?: string): Command => ({
      id: `go:${url}`,
      group: msg('Go to'),
      label,
      sheet,
      run: () => void this.router.navigateByUrl(url),
    });
    const look = (
      label: string,
      preference: 'light' | 'dark' | 'system',
    ): Command => ({
      id: `theme:${preference}`,
      group: msg('Appearance'),
      label,
      run: () => this.theme.set(preference),
    });
    const help: Command[] = [
      {
        id: 'help:shortcuts',
        group: msg('Help'),
        label: msg('Keyboard shortcuts'),
        run: () => void this.shortcutsDialog.toggle(),
      },
    ];
    const appearance = [
      look(msg('Use the light theme'), 'light'),
      look(msg('Use the dark theme'), 'dark'),
      look(msg('Follow this device’s theme'), 'system'),
    ];
    if (!this.auth.isAuthenticated()) return appearance;
    return [
      // Every sheet of the set, by its name or by its number.
      ...SHEETS.map((sheet) => go(sheet.name, sheet.url, sheet.number)),
      go(msg('AI assistant settings'), '/settings/ai'),
      go(msg('API keys'), '/settings/api-keys'),
      go(msg('Keyboard shortcut settings'), '/settings/shortcuts'),
      ...help,
      ...appearance,
      {
        id: 'sign-out',
        group: msg('Account'),
        label: msg('Sign out'),
        run: () => void this.auth.signOut(),
      },
    ];
  }
}
