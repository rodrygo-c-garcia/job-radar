import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { Icon, type IconName } from '../shared/icon';
import { signOf, type TechnologyKind } from '../shared/domain/technologies';
import { LOGOS } from './technology-logos';

const KIND_ICONS: Record<TechnologyKind, IconName> = {
  ai: 'spark',
  api: 'plug',
  cloud: 'cloud',
  data: 'chart',
  database: 'database',
  interface: 'window',
  java: 'cup',
  language: 'code',
  pipeline: 'loop',
  practice: 'layers',
  queue: 'queue',
  server: 'server',
  test: 'flask',
  tool: 'box',
};

/**
 * The logo of a technology in a white circle, or a quiet icon of its kind. Only
 * a drawing: its name is always next to it.
 */
@Component({
  selector: 'app-technology-sign',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.quiet]': '!logo()' },
  template: `
    @if (logo(); as logo) {
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path [attr.d]="logo.path" [attr.fill]="'#' + logo.hex" />
      </svg>
    } @else {
      <app-icon [name]="icon()" />
    }
  `,
  styles: `
    :host {
      --icon-size: calc(var(--sign-size, 28px) * 0.6);

      display: inline-grid;
      place-items: center;
      flex: none;
      width: var(--sign-size, 28px);
      height: var(--sign-size, 28px);
      border: 1px solid var(--line);
      border-radius: 50%;
      background: #ffffff;
    }

    :host(.quiet) {
      background: var(--soft);
      color: var(--ink-soft);
    }

    svg {
      width: var(--icon-size);
      height: var(--icon-size);
    }
  `,
})
export class TechnologySign {
  readonly name = input.required<string>();

  private readonly sign = computed(() => signOf(this.name()));
  protected readonly logo = computed(() => {
    const { logo } = this.sign();
    return logo && LOGOS[logo];
  });
  protected readonly icon = computed(() => KIND_ICONS[this.sign().kind]);
}
