import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import {
  KeyRound,
  Keyboard,
  Link2,
  LockKeyhole,
  Palette,
  Plug,
  Sparkles,
  TriangleAlert,
  UserRound,
} from 'lucide';
import { Icon } from '../../core/ui/icon';
import { I18n, msg } from '../../core/i18n/i18n.service';

@Component({
  selector: 'fg-settings-page',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="settings">
      <h1 class="settings__title">{{ t('Settings') }}</h1>
      <nav class="settings__nav" [attr.aria-label]="t('Settings sections')">
        @for (section of sections; track section.path) {
          <a
            class="settings__link"
            [routerLink]="section.path"
            routerLinkActive="is-active"
            ariaCurrentWhenActive="page"
          >
            <fg-icon [icon]="section.icon" />
            {{ t(section.label) }}
          </a>
        }
      </nav>
      <div class="settings__content">
        <router-outlet />
      </div>
    </div>
  `,
  styleUrl: './settings.page.scss',
})
export class SettingsPage {
  protected readonly t = inject(I18n).t;
  protected readonly sections = [
    { path: 'profile', label: msg('Profile'), icon: UserRound },
    { path: 'appearance', label: msg('Appearance'), icon: Palette },
    { path: 'shortcuts', label: msg('Shortcuts'), icon: Keyboard },
    { path: 'password', label: msg('Password'), icon: LockKeyhole },
    { path: 'accounts', label: msg('Connected accounts'), icon: Link2 },
    { path: 'api-keys', label: msg('API keys'), icon: KeyRound },
    { path: 'apps', label: msg('Connected apps'), icon: Plug },
    { path: 'ai', label: msg('AI assistant'), icon: Sparkles },
    { path: 'danger', label: msg('Delete account'), icon: TriangleAlert },
  ];
}
