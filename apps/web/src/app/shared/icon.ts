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
  warning: 'M12 4 2.8 19.5h18.4zM12 10v4.3M12 16.9v.1',
  calendar: 'M4.5 6h15v13.5h-15zM4.5 10.5h15M8.5 3.5V7M15.5 3.5V7',
  building:
    'M5 20.5V4.5h9v16M14 9.5h5v11M3.5 20.5h17M8 8.5h3M8 12.5h3M8 16.5h3',
  pin: 'M12 20.5s-6.5-5.7-6.5-10.5a6.5 6.5 0 0 1 13 0c0 4.8-6.5 10.5-6.5 10.5M9.8 10a2.2 2.2 0 1 0 4.4 0 2.2 2.2 0 1 0-4.4 0',
  globe:
    'M3.5 12a8.5 8.5 0 1 0 17 0 8.5 8.5 0 1 0-17 0M3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17',
  question:
    'M3.5 12a8.5 8.5 0 1 0 17 0 8.5 8.5 0 1 0-17 0M9.7 9.7a2.4 2.4 0 1 1 3.3 2.2c-.7.3-1 .8-1 1.6M12 16.4v.1',
  briefcase: 'M4 8.5h16v11H4zM9 8.5V5.5h6v3M4 13h16',
  house: 'M4 11.5 12 5l8 6.5M6.5 10v9.5h11V10M10.5 19.5v-5h3v5',
  medal:
    'M7 14.5a5 5 0 1 0 10 0 5 5 0 1 0-10 0M9 10 6.5 4M15 10l2.5-6M10.5 4 12 7.5 13.5 4',
  degree:
    'M2.5 9.5 12 5l9.5 4.5L12 14zM6.5 11.5V16c3 2.5 8 2.5 11 0v-4.5M21.5 9.5V15',
  speech: 'M4 5.5h16v11h-8.5L7 20v-3.5H4z',
  code: 'm8.5 7.5-5 4.5 5 4.5M15.5 7.5l5 4.5-5 4.5',
  database:
    'M5 6.5c0-3.3 14-3.3 14 0s-14 3.3-14 0M5 6.5v11c0 3.3 14 3.3 14 0v-11M5 12c0 3.3 14 3.3 14 0',
  cloud: 'M7.5 18.5a4 4 0 0 1-.5-8 5.5 5.5 0 0 1 10.5.5 3.8 3.8 0 0 1 0 7.5z',
  plug: 'M8.5 3.5v5M15.5 3.5v5M6 8.5h12v3a6 6 0 0 1-12 0zM12 17.5v3.5',
  flask:
    'M9 3.5h6M10 3.5v6L5 18.5c-.5 1 .2 2 1.3 2h11.4c1.1 0 1.8-1 1.3-2l-5-9v-6M7.5 14.5h9',
  loop: 'M12 12c-2-2.7-3.5-4-5.5-4a4 4 0 0 0 0 8c2 0 3.5-1.3 5.5-4s3.5-4 5.5-4a4 4 0 0 1 0 8c-2 0-3.5-1.3-5.5-4',
  layers:
    'm12 4 8.5 4.5L12 13 3.5 8.5zM3.5 12.5 12 17l8.5-4.5M3.5 16.5 12 21l8.5-4.5',
  cup: 'M5 9.5h11.5V15a4.5 4.5 0 0 1-4.5 4.5H9.5A4.5 4.5 0 0 1 5 15zM16.5 11h1.5a2.5 2.5 0 0 1 0 5h-1.7M8.5 3.5c-1 1.2 1 2 0 3.2M12.5 3.5c-1 1.2 1 2 0 3.2',
  queue: 'M4 5h16v3.5H4zM4 11.5h16M4 15.5h16M4 19.5h16',
  server:
    'M4 4.5h16v6H4zM4 13.5h16v6H4zM7.5 7.5v.1M7.5 16.5v.1M11 7.5h5.5M11 16.5h5.5',
  window: 'M3.5 5h17v14h-17zM3.5 9.5h17M9 9.5V19',
  spark:
    'M12 3.5c.8 5.2 3.3 7.7 8.5 8.5-5.2.8-7.7 3.3-8.5 8.5-.8-5.2-3.3-7.7-8.5-8.5 5.2-.8 7.7-3.3 8.5-8.5Z',
  chart: 'M4 20h16M7 20v-7M12 20V5M17 20v-10',
  box: 'm12 3.5 8 4.3v8.4l-8 4.3-8-4.3V7.8zM4 7.8l8 4.4 8-4.4M12 12.2v8.3',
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
