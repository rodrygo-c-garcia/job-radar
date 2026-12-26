import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';

/** Strokes in a box of 24 by 24. */
const ICONS = {
  'arrow-up-right': 'M7 17 17 7M8.5 7H17v8.5',
  'arrow-left': 'M19 12H5M11 6l-6 6 6 6',
  'chevron-down': 'm6 9 6 6 6-6',
  sun: 'M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4',
  moon: 'M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z',
  search: 'M4.5 11a6.5 6.5 0 1 0 13 0 6.5 6.5 0 1 0-13 0m11.5 5 4.5 4.5',
  clock: 'M3.5 12a8.5 8.5 0 1 0 17 0 8.5 8.5 0 1 0-17 0M12 7.5V12l3 2',
  refresh: 'M20 11a8 8 0 1 0-.6 4.5M20 4.5V11h-6.5',
  pause: 'M9 6v12M15 6v12',
  alert: 'M12 8v5M12 16.5v.1M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0',
  check: 'm5 12.5 4.5 4.5L19 7.5',
  minus: 'M5 12h14',
  cross: 'M6 6l12 12M18 6 6 18',
  heart:
    'M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z',
  send: 'M21 3 10 14M21 3l-7 18-4-7-7-4Z',
};

export type IconName = keyof typeof ICONS;

/** Only a drawing: the text next to it says what it means. */
@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path [attr.d]="path()" />
    </svg>
  `,
  styles: `
    :host {
      display: inline-flex;
      flex: none;
    }

    svg {
      width: var(--icon-size, 20px);
      height: var(--icon-size, 20px);
      fill: none;
      stroke: currentColor;
      stroke-width: var(--icon-stroke, 1.8);
      stroke-linecap: round;
      stroke-linejoin: round;
    }
  `,
})
export class Icon {
  readonly name = input.required<IconName>();

  protected readonly path = computed(() => ICONS[this.name()]);
}
