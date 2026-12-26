import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  output,
  viewChild,
} from '@angular/core';
import { DISCARD_REASONS } from '../domain/mark';

/**
 * Asks why a job is discarded. The browser keeps the focus inside, closes it
 * with Escape and gives the focus back.
 */
@Component({
  selector: 'app-discard-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './discard-dialog.html',
  styleUrl: './discard-dialog.css',
})
export class DiscardDialog {
  /** With the reason, or null without one. */
  readonly discarded = output<string | null>();

  protected readonly reasons = DISCARD_REASONS;

  private readonly dialog =
    viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly form =
    viewChild.required<ElementRef<HTMLFormElement>>('form');

  open(): void {
    const dialog = this.dialog().nativeElement;
    // They keep the ones of the last time.
    this.form().nativeElement.reset();
    dialog.returnValue = '';
    dialog.showModal();
  }

  protected close(): void {
    if (this.dialog().nativeElement.returnValue !== 'discard') return;
    const reason = new FormData(this.form().nativeElement).get('reason');
    this.discarded.emit(typeof reason === 'string' ? reason : null);
  }
}
