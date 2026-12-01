import { TestBed } from '@angular/core/testing';
import { ToastHost, ToastService } from './toast';

describe('toasts', () => {
  let toasts: ToastService;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({ imports: [ToastHost] });
    toasts = TestBed.inject(ToastService);
  });

  afterEach(() => vi.useRealTimers());

  const messages = () => toasts.toasts().map((toast) => toast.message);

  it('go away by themselves, errors later than the rest', () => {
    toasts.success('Saved');
    toasts.error('Could not save');
    vi.advanceTimersByTime(3600);
    expect(messages()).toEqual(['Could not save']);
    vi.advanceTimersByTime(3500);
    expect(messages()).toEqual([]);
  });

  it('stay for as long as somebody is on them, and a moment longer', () => {
    toasts.success('Saved');
    vi.advanceTimersByTime(3000);
    toasts.pause();
    vi.advanceTimersByTime(60_000);
    expect(messages()).toEqual(['Saved']);
    // Not gone the instant the pointer leaves.
    toasts.resume();
    vi.advanceTimersByTime(1900);
    expect(messages()).toEqual(['Saved']);
    vi.advanceTimersByTime(200);
    expect(messages()).toEqual([]);
  });

  it('offer one thing to do about them, long enough to do it', () => {
    const undo = vi.fn();
    toasts.success('Moved to the trash', {
      action: { label: 'Undo', run: undo },
    });
    vi.advanceTimersByTime(7000);
    expect(messages()).toEqual(['Moved to the trash']);

    const fixture = TestBed.createComponent(ToastHost);
    fixture.detectChanges();
    const button = (
      fixture.nativeElement as HTMLElement
    ).querySelector<HTMLButtonElement>('.toast__action');
    expect(button?.textContent?.trim()).toBe('Undo');
    button?.click();
    expect(undo).toHaveBeenCalledTimes(1);
    expect(messages()).toEqual([]);
  });

  it('pause when the pointer or the focus is on them', () => {
    toasts.error('Could not save');
    const fixture = TestBed.createComponent(ToastHost);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    host.dispatchEvent(new Event('pointerenter'));
    vi.advanceTimersByTime(30_000);
    expect(messages()).toEqual(['Could not save']);
    host.dispatchEvent(new Event('pointerleave'));
    vi.advanceTimersByTime(7100);
    expect(messages()).toEqual([]);
  });
});
