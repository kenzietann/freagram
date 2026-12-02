import {
  CdkMenu,
  CdkMenuGroup,
  CdkMenuItem,
  CdkMenuItemRadio,
  CdkMenuTrigger,
} from '@angular/cdk/menu';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import {
  BookOpen,
  Keyboard,
  LogOut,
  Monitor,
  Moon,
  Settings,
  Sun,
} from 'lucide';
import { Keys } from '../core/shortcuts/keys';
import { Shortcuts } from '../core/shortcuts/shortcuts';
import { ShortcutsDialogService } from '../core/shortcuts/shortcuts-dialog.service';
import { AuthService } from '../core/auth/auth.service';
import {
  type ThemePreference,
  ThemeService,
} from '../core/theme/theme.service';
import { Avatar } from '../core/ui/avatar';
import { Icon } from '../core/ui/icon';
import { I18n, msg } from '../core/i18n/i18n.service';

@Component({
  selector: 'fg-user-menu',
  imports: [
    Avatar,
    Icon,
    Keys,
    CdkMenu,
    CdkMenuGroup,
    CdkMenuItem,
    CdkMenuItemRadio,
    CdkMenuTrigger,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (auth.user(); as user) {
      <button
        type="button"
        class="trigger"
        [cdkMenuTriggerFor]="menu"
        [attr.aria-label]="t('Account menu for {name}', { name: user.name })"
      >
        <fg-avatar [name]="user.name" [src]="user.avatarUrl" [size]="28" />
      </button>

      <ng-template #menu>
        <div class="fg-menu" cdkMenu>
          <div class="identity">
            <fg-avatar [name]="user.name" [src]="user.avatarUrl" [size]="36" />
            <div class="identity__text">
              <span class="identity__name">{{ user.name }}</span>
              <span class="identity__email">{{ user.email }}</span>
            </div>
          </div>
          <div class="fg-menu__separator" role="separator"></div>

          <button
            type="button"
            class="fg-menu__item"
            cdkMenuItem
            (cdkMenuItemTriggered)="openSettings()"
          >
            <fg-icon [icon]="icons.settings" />
            {{ t('Settings') }}
          </button>
          <button
            type="button"
            class="fg-menu__item"
            cdkMenuItem
            (cdkMenuItemTriggered)="openGuide()"
          >
            <fg-icon [icon]="icons.guide" />
            {{ t('User guide') }}
          </button>
          <button
            type="button"
            class="fg-menu__item"
            cdkMenuItem
            (cdkMenuItemTriggered)="shortcutsDialog.toggle()"
          >
            <fg-icon [icon]="icons.keyboard" />
            <span class="grow">{{ t('Keyboard shortcuts') }}</span>
            <fg-keys class="is-small" [combo]="shortcuts.keys('help')" />
          </button>

          <div class="fg-menu__separator" role="separator"></div>
          <div class="fg-menu__label" id="user-menu-theme">
            {{ t('Theme') }}
          </div>
          <div cdkMenuGroup aria-labelledby="user-menu-theme">
            @for (option of themeOptions; track option.value) {
              <button
                type="button"
                class="fg-menu__item"
                cdkMenuItemRadio
                [cdkMenuItemChecked]="theme.preference() === option.value"
                (cdkMenuItemTriggered)="theme.set(option.value)"
              >
                <fg-icon [icon]="option.icon" />
                {{ t(option.label) }}
              </button>
            }
          </div>

          <div class="fg-menu__separator" role="separator"></div>
          <button
            type="button"
            class="fg-menu__item"
            cdkMenuItem
            (cdkMenuItemTriggered)="auth.signOut()"
          >
            <fg-icon [icon]="icons.signOut" />
            {{ t('Sign out') }}
          </button>
        </div>
      </ng-template>
    }
  `,
  styles: `
    .grow {
      flex: 1;
    }

    .trigger {
      display: grid;
      place-items: center;
      width: var(--fg-control-height);
      height: var(--fg-control-height);
      border-radius: 50%;
      cursor: pointer;
      transition: box-shadow var(--fg-duration-fast) var(--fg-ease);

      &:hover,
      &[aria-expanded='true'] {
        box-shadow:
          0 0 0 2px var(--fg-surface),
          0 0 0 4px var(--fg-rule);
      }

      &:focus-visible {
        border-radius: 50%;
      }
    }

    .identity {
      display: flex;
      align-items: center;
      gap: var(--fg-space-3);
      padding: var(--fg-space-2);
      min-width: 0;
    }

    .identity__text {
      display: grid;
      min-width: 0;
    }

    .identity__name {
      font-weight: 600;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .identity__email {
      color: var(--fg-text-muted);
      font-size: var(--fg-text-sm);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  `,
})
export class UserMenu {
  protected readonly t = inject(I18n).t;
  protected readonly auth = inject(AuthService);
  protected readonly theme = inject(ThemeService);
  private readonly router = inject(Router);

  protected readonly icons = {
    settings: Settings,
    signOut: LogOut,
    guide: BookOpen,
    keyboard: Keyboard,
  };
  protected readonly shortcuts = inject(Shortcuts);
  protected readonly shortcutsDialog = inject(ShortcutsDialogService);
  protected readonly themeOptions: ReadonlyArray<{
    value: ThemePreference;
    label: string;
    icon: typeof Sun;
  }> = [
    { value: 'light', label: msg('Light'), icon: Sun },
    { value: 'dark', label: msg('Dark'), icon: Moon },
    { value: 'system', label: msg('System'), icon: Monitor },
  ];

  protected openGuide(): void {
    void this.router.navigate(['/guide']);
  }

  protected openSettings(): void {
    void this.router.navigate(['/settings']);
  }
}
