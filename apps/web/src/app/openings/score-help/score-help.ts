import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  input,
  viewChild,
} from '@angular/core';
import { MINIMUM_SHOWN, SCORE_RULES } from '../../shared/domain/score-rules';
import { LEVEL_NAMES, listTitle } from '../domain/groups';
import type { MatchLevel } from '../domain/opening';
import { GROUP_NAMES, GROUP_WORDS, toneOf } from '../domain/score-groups';
import { exampleOf, markedScore, zones } from '../domain/score-help';

const { brakes, minimums, weights, yearsShort } = SCORE_RULES;

const ZONE_WORDS: Record<MatchLevel, { means: string; warns: boolean }> = {
  low: { means: 'Te falta algo importante de lo que piden.', warns: false },
  try: {
    means: 'Cumplís una parte. Mirá qué te falta antes de postular.',
    warns: true,
  },
  apply: { means: 'Cumplís lo principal. Vale la pena postular.', warns: true },
};

/** What each part of the example says of the person. */
const EXAMPLE_WORDS = {
  technologies: 'Tenés todas las que exige',
  experience: 'Tenés 3 años y piden 5',
  role: 'Es de full stack',
  desirable: 'Tenés una de las dos',
  conditions: 'Tenés el título',
};

/** What a score means and where it comes from. */
@Component({
  selector: 'app-score-help',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './score-help.html',
  styleUrl: './score-help.css',
})
export class ScoreHelp {
  /** The one of the job that it is opened from, or null. */
  readonly score = input<number | null>(null);

  protected readonly marked = computed(() => markedScore(this.score()));

  protected readonly zones = zones().map((zone) => ({
    ...zone,
    ...ZONE_WORDS[zone.level],
    name: LEVEL_NAMES[zone.level],
    list: listTitle(zone.level),
    /** The next one starts where this one ends. */
    width: (zone.to === 100 ? 100 : zone.to + 1) - zone.from,
  }));
  protected readonly minimumShown = MINIMUM_SHOWN;
  protected readonly limits = [0, minimums.try, minimums.apply, 100];

  protected readonly groups = GROUP_NAMES.map((name) => ({
    name,
    ...GROUP_WORDS[name],
    tone: toneOf(name),
    weight: weights[name],
  }));
  private readonly heaviest = Math.max(...Object.values(weights));

  protected readonly example = {
    ...exampleOf(),
    level: LEVEL_NAMES[markedScore(exampleOf().limit)?.level ?? 'low'],
    parts: exampleOf().parts.map((part) => ({
      ...part,
      label: GROUP_WORDS[part.name].label,
      tone: toneOf(part.name),
      why: EXAMPLE_WORDS[part.name],
    })),
  };

  /** From the hardest one. The ones of an internship have the same limit. */
  protected readonly brakes = [
    {
      limit: brakes['main-technology-missing'],
      when: 'Si te falta la tecnología principal',
      why: 'porque sin ella es difícil que avances',
    },
    {
      limit: brakes['unpaid-internship'],
      when: 'Si es una pasantía sin paga, o no lo aclara',
      why: 'porque puede que no te paguen',
    },
    {
      limit: brakes['not-from-here'],
      when: 'Si no se puede hacer desde Bolivia, o pide ir a una oficina fuera de tus ciudades',
      why: 'porque no lo podrías tomar desde acá',
    },
    {
      limit: brakes['above-his-experience'],
      when: `Si te faltan ${yearsShort} años o más de los que piden`,
      why: 'porque suelen elegir a alguien con más experiencia',
    },
    {
      limit: brakes['no-technologies'],
      when: 'Si el aviso no nombra ninguna tecnología',
      why: 'porque no hay con qué comparar la parte que más pesa',
    },
  ];

  private readonly dialog =
    viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  open(): void {
    const { nativeElement } = this.dialog();
    nativeElement.showModal();
    nativeElement.scrollTop = 0;
  }

  /** As long as what it weighs, and the heaviest one is the whole bar. */
  protected barOf(weight: number): number {
    return (weight / this.heaviest) * 100;
  }
}
