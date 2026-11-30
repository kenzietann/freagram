import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Link2, Palette, TriangleAlert, UserRound } from 'lucide';
import { Icon } from '../../core/ui/icon';

@Component({
  selector: 'fg-settings-page',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="settings">
      <h1 class="settings__title">Settings</h1>
      <nav class="settings__nav" aria-label="Settings sections">
        @for (section of sections; track section.path) {
          <a
            class="settings__link"
            [routerLink]="section.path"
            routerLinkActive="is-active"
            ariaCurrentWhenActive="page"
          >
            <fg-icon [icon]="section.icon" />
            {{ section.label }}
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
  protected readonly sections = [
    { path: 'profile', label: 'Profile', icon: UserRound },
    { path: 'appearance', label: 'Appearance', icon: Palette },
    { path: 'accounts', label: 'Connected accounts', icon: Link2 },
    { path: 'danger', label: 'Delete account', icon: TriangleAlert },
  ];
}
