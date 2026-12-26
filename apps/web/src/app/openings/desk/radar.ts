import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { RadarScreen } from '../../shared/radar-screen';
import type { Job } from '../domain/opening';
import { radarDots } from '../domain/radar';

/** The open jobs around the user: the nearer, the better they fit. */
@Component({
  selector: 'app-radar',
  imports: [RadarScreen],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-radar-screen
      role="img"
      [attr.aria-label]="description()"
      [dots]="dots()"
    />
    <p>Más cerca del centro, más va con vos</p>
  `,
  styleUrl: './radar.css',
})
export class Radar {
  readonly jobs = input.required<Job[]>();
  readonly now = input.required<Date>();

  protected readonly dots = computed(() => radarDots(this.jobs(), this.now()));
  protected readonly description = computed(() => {
    const count = this.dots().length;
    if (count === 0) return 'Radar sin vacantes analizadas todavía';
    const what = count === 1 ? 'una vacante' : `${count} vacantes`;
    return `Radar con ${what}: cuanto más cerca del centro, mejor puntaje`;
  });
}
