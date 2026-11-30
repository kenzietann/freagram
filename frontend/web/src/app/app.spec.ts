import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { ToastService } from './core/ui/toast';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('hosts the router outlet and the toast region', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('router-outlet')).not.toBeNull();
    expect(element.querySelector('fg-toast-host')).not.toBeNull();
  });

  it('announces toasts: successes politely, errors assertively', async () => {
    const fixture = TestBed.createComponent(App);
    const toasts = TestBed.inject(ToastService);
    toasts.success('Saved');
    toasts.error('Could not save');
    await fixture.whenStable();

    const element = fixture.nativeElement as HTMLElement;
    const polite = element.querySelector('[aria-live="polite"]');
    const assertive = element.querySelector('[aria-live="assertive"]');
    expect(polite?.textContent).toContain('Saved');
    expect(polite?.textContent).not.toContain('Could not save');
    expect(assertive?.textContent).toContain('Could not save');
  });
});
