import { Injectable, effect, inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { type RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { I18n } from './i18n.service';

/**
 * Page titles in the chosen language. Route titles are English texts (with
 * " — Freagram"), translated here, and again when the language changes.
 * A page that sets its own title (a diagram's name) does so after this.
 */
@Injectable({ providedIn: 'root' })
export class TranslatedTitleStrategy extends TitleStrategy {
  private readonly i18n = inject(I18n);
  private readonly title = inject(Title);
  private english: string | null = null;

  constructor() {
    super();
    effect(() => {
      this.i18n.locale();
      if (this.english) this.title.setTitle(this.i18n.t(this.english));
    });
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const title = this.buildTitle(snapshot);
    this.english = title ?? null;
    if (title) this.title.setTitle(this.i18n.t(title));
  }
}
