import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { Job } from '../domain/opening';
import { RADAR, radarDots } from '../domain/radar';

const VIEW_BOX = [
  -RADAR.width / 2,
  -RADAR.height / 2,
  RADAR.width,
  RADAR.height,
].join(' ');

/** The open jobs around the user: the nearer, the better they fit. */
@Component({
  selector: 'app-radar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './radar.html',
  styleUrl: './radar.css',
})
export class Radar {
  readonly jobs = input.required<Job[]>();
  readonly now = input.required<Date>();

  protected readonly viewBox = VIEW_BOX;
  protected readonly rings = [26, 58, 92, 130];
  protected readonly dots = computed(() => radarDots(this.jobs(), this.now()));
  protected readonly description = computed(() => {
    const count = this.dots().length;
    if (count === 0) return 'Radar sin vacantes analizadas todavía';
    const what = count === 1 ? 'una vacante' : `${count} vacantes`;
    return `Radar con ${what}: cuanto más cerca del centro, mejor puntaje`;
  });
}
