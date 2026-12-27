import {
  afterNextRender,
  ApplicationRef,
  ChangeDetectionStrategy,
  Component,
  computed,
  DOCUMENT,
  ElementRef,
  inject,
  input,
} from '@angular/core';
import { Icon } from '../../shared/icon';
import { type MarkedJob, Marks } from '../data/marks';
import { MARK_NAMES } from '../domain/mark';
import type { MarkStatus } from '../domain/opening';
import { DiscardDialog } from './discard-dialog';

/** What the user can decide about a job, as parts of the row that has it. */
@Component({
  selector: 'app-mark-buttons',
  imports: [DiscardDialog, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './mark-buttons.html',
  styleUrl: './mark-buttons.css',
})
export class MarkButtons {
  readonly job = input.required<MarkedJob>();
  /** Whether to offer "Ya me postulé" too. */
  readonly canApply = input(false);

  private readonly marks = inject(Marks);
  private readonly document = inject(DOCUMENT);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  /** Of the whole app, because a change can take this row away. */
  private readonly injector = inject(ApplicationRef).injector;

  private readonly mark = computed(() => this.marks.of(this.job()));
  protected readonly isInterested = computed(
    () => this.mark().status === 'interested',
  );
  /** What was decided, or null while it is not. */
  protected readonly decision = computed(() => {
    const { status, reason } = this.mark();
    if (status !== 'applied' && status !== 'discarded') return null;
    const name = MARK_NAMES[status];
    return {
      icon: status === 'applied' ? ('check' as const) : ('cross' as const),
      text: reason
        ? `${name}: ${reason.charAt(0).toLowerCase()}${reason.slice(1)}`
        : name,
    };
  });

  protected change(status: MarkStatus, reason: string | null = null): void {
    this.marks.decide(this.job(), { status, reason });
    afterNextRender(
      { write: () => this.recoverFocus() },
      { injector: this.injector },
    );
  }

  /** The button that was used can be gone, and the focus with it. */
  private recoverFocus(): void {
    if (this.document.activeElement !== this.document.body) return;
    const { nativeElement: host } = this.host;
    const next = host.isConnected
      ? host.querySelector('button')
      : this.document.querySelector('main');
    next?.focus({ preventScroll: true });
  }
}
