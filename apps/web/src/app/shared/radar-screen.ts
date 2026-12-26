import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RADAR, type RadarDot } from './domain/radar';

const VIEW_BOX = [
  -RADAR.width / 2,
  -RADAR.height / 2,
  RADAR.width,
  RADAR.height,
].join(' ');

/** Only the drawing: who uses it says what it means. */
@Component({
  selector: 'app-radar-screen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      [attr.viewBox]="viewBox"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      @for (ring of rings; track ring) {
        <circle [attr.r]="ring" />
      }
      @for (dot of dots(); track $index) {
        <circle
          class="dot"
          [class.best]="dot.isBest"
          [attr.cx]="dot.x"
          [attr.cy]="dot.y"
          [attr.r]="dot.isBest ? 5.5 : 3.6"
        />
      }
    </svg>
  `,
  styleUrl: './radar-screen.css',
})
export class RadarScreen {
  readonly dots = input.required<RadarDot[]>();

  protected readonly viewBox = VIEW_BOX;
  protected readonly rings = [26, 58, 92, 130];
}
