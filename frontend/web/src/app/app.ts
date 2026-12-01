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

  constructor() {
    inject(CommandRegistry).provide(() => this.commands());
  }

  /** Ctrl/⌘ + K opens the command palette, wherever the focus is. */
  @HostListener('document:keydown', ['$event'])
  protected onKeyDown(event: KeyboardEvent): void {
    this.palette.handleKey(event);
  }

  /** What can be done on every page. */
  private commands(): Command[] {
    const go = (label: string, url: string): Command => ({
      id: `go:${url}`,
      group: 'Go to',
      label,
      run: () => void this.router.navigateByUrl(url),
    });
    const look = (
      label: string,
      preference: 'light' | 'dark' | 'system',
    ): Command => ({
      id: `theme:${preference}`,
      group: 'Appearance',
      label,
      run: () => this.theme.set(preference),
    });
    const appearance = [
      look('Use the light theme', 'light'),
      look('Use the dark theme', 'dark'),
      look('Follow this device’s theme', 'system'),
    ];
    if (!this.auth.isAuthenticated()) return appearance;
    return [
      go('All diagrams', '/'),
      go('Favorites', '/favorites'),
      go('Shared with me', '/shared'),
      go('Trash', '/trash'),
      go('Connect an AI agent', '/connect'),
      go('Settings', '/settings'),
      go('AI assistant settings', '/settings/ai'),
      go('API keys', '/settings/api-keys'),
      ...appearance,
      {
        id: 'sign-out',
        group: 'Account',
        label: 'Sign out',
        run: () => void this.auth.signOut(),
      },
    ];
  }
}
