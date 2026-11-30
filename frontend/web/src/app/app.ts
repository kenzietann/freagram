import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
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
export class App {}
