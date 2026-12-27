import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  ElementRef,
  inject,
} from '@angular/core';
import { type ToastAction, Toaster } from './toaster';

/**
 * The messages of the toaster. The region is always in the page, so that screen
 * readers say what appears in it, and it never takes the focus.
 */
@Component({
  selector: 'app-toast',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'status',
    // Only the new message is said, and not the ones next to it again.
    'aria-atomic': 'false',
    '(pointerenter)': 'toaster.hold()',
    '(pointerleave)': 'leave()',
    '(focusin)': 'enter($event)',
    '(focusout)': 'leave()',
  },
  template: `
    @for (toast of toaster.toasts(); track toast) {
      <div class="message">
        <span>{{ toast.text }}</span>
        @if (toast.action; as action) {
          <button type="button" (click)="run(action)">{{ action.name }}</button>
        }
      </div>
    }
  `,
  styleUrl: './toast.css',
})
export class ToastRegion {
  protected readonly toaster = inject(Toaster);

  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** What had the focus before the user came here with the keyboard. */
  private origin: HTMLElement | null = null;

  protected enter({ relatedTarget }: FocusEvent): void {
    this.toaster.hold();
    // From one message to another, the user came from the same place.
    if (this.isInside(relatedTarget)) return;
    this.origin = relatedTarget instanceof HTMLElement ? relatedTarget : null;
  }

  protected leave(): void {
    this.toaster.release();
  }

  protected run(action: ToastAction): void {
    const hadFocus = this.isInside(this.document.activeElement);
    action.run();
    // Its button leaves the page now, and the focus would be lost with it.
    if (hadFocus) this.returnFocus();
  }

  private isInside(target: EventTarget | null): boolean {
    return target instanceof Node && this.host.nativeElement.contains(target);
  }

  private returnFocus(): void {
    const target = this.origin?.isConnected
      ? this.origin
      : this.document.querySelector<HTMLElement>('main');
    target?.focus({ preventScroll: true });
  }
}
