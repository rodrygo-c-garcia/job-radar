import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { injectNow } from '../core/now';
import { Icon } from '../shared/icon';
import { Sources } from './data/sources';
import { findNextRead } from './domain/read-times';

/** When the sites are read again, and how long until then. */
@Component({
  selector: 'app-next-read',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (next(); as next) {
      <p>
        <app-icon name="clock" />
        <span
          ><span class="subject">El radar </span
          ><span class="verb">vuelve</span> a buscar
          <strong>{{ next.when }}</strong></span
        >&ngsp;
        @if (next.left) {
          <span class="left">{{ next.left }}</span>
        }
      </p>
    } @else if (sources.isWaiting()) {
      <p class="skeleton" aria-hidden="true">
        <app-icon name="clock" />
        <i class="shape line"></i>
      </p>
    }
  `,
  styleUrl: './next-read.css',
})
export class NextRead {
  protected readonly sources = inject(Sources);
  private readonly now = injectNow();

  protected readonly next = computed(() =>
    findNextRead(this.sources.all() ?? [], this.now()),
  );
}
