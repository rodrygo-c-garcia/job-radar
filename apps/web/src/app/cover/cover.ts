import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Marks } from '../openings/data/marks';
import { Openings } from '../openings/data/openings';
import {
  countByPlace,
  pickClosingToday,
  seeAllText,
} from '../openings/domain/highlights';
import { radarDots } from '../openings/domain/radar';
import { splitShown } from '../openings/domain/shown';
import { Profile } from '../profile/profile';
import { Icon } from '../shared/icon';
import { RadarScreen } from '../shared/radar-screen';
import { Sources } from '../sources/data/sources';
import { NextRead } from '../sources/next-read';

/**
 * The first page. The title and the button are always there, and the rest only
 * once the API says it: a failure is told by the page where the button goes.
 */
@Component({
  selector: 'app-cover',
  imports: [Icon, NextRead, RadarScreen, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './cover.html',
  styleUrl: './cover.css',
})
export class Cover {
  protected readonly profile = inject(Profile);
  protected readonly sources = inject(Sources);

  private readonly marks = inject(Marks);
  protected readonly open = inject(Openings).open;

  /** With the size of its line and of its longest word, to fit in the screen. */
  protected readonly forWhom = computed(() => {
    const name = this.profile.displayName();
    if (!name) return null;
    return {
      name,
      lineLength: 'para '.length + name.length,
      wordLength: Math.max(...name.split(/\s+/).map((word) => word.length)),
    };
  });

  protected readonly today = computed(() => {
    const reading = this.open.last();
    if (!reading) return null;
    const { shown: jobs } = splitShown(
      this.marks.apply(reading.value),
      reading.at,
    );
    return {
      dots: radarDots(jobs, reading.at),
      seeAll: seeAllText(jobs, reading.at),
      places: countByPlace(jobs, reading.at),
      closing: closingLink(
        pickClosingToday(jobs, reading.at).map(({ opening }) => opening.id),
      ),
    };
  });

  /** How many are read. */
  protected readonly sites = computed(
    () => this.sources.all()?.filter(({ enabled }) => enabled).length ?? 0,
  );

  constructor() {
    this.open.refresh();
    this.sources.refresh();
  }
}

/** To the detail when it is only one. */
function closingLink([first, ...others]: number[]) {
  if (first === undefined) return null;
  return others.length === 0
    ? { text: 'Una cierra hoy', path: ['/vacantes', first] }
    : { text: `${others.length + 1} cierran hoy`, path: ['/vacantes'] };
}
