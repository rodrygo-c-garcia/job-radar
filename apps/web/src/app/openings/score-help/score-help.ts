import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  viewChild,
} from '@angular/core';
import { SCORE_RULES } from '../../shared/domain/score-rules';
import { LEVEL_NAMES } from '../domain/groups';
import { GROUP_NAMES, GROUP_WORDS } from '../domain/score-groups';

const { brakes, minimums, weights, yearsShort } = SCORE_RULES;

/** A posting that a brake limits, to see what it does. */
const EXAMPLE_SUM = 85;

/** What a score means and where it comes from. The same for every job. */
@Component({
  selector: 'app-score-help',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './score-help.html',
  styleUrl: './score-help.css',
})
export class ScoreHelp {
  protected readonly groups = GROUP_NAMES.map((name) => ({
    name,
    ...GROUP_WORDS[name],
    weight: weights[name],
  }));

  protected readonly levels = [
    {
      name: 'apply',
      range: `${minimums.apply} a 100`,
      title: LEVEL_NAMES.apply,
      what: 'Encajás bien. Te avisa.',
    },
    {
      name: 'try',
      range: `${minimums.try} a ${minimums.apply - 1}`,
      title: LEVEL_NAMES.try,
      what: 'Encajás en parte. También te avisa.',
    },
    {
      name: 'low',
      range: `0 a ${minimums.try - 1}`,
      title: LEVEL_NAMES.low,
      what: 'Encajás poco. Se guarda en la lista.',
    },
  ];

  protected readonly example = {
    sum: EXAMPLE_SUM,
    limit: brakes['above-his-experience'],
    years: yearsShort,
  };

  /** From the hardest one. The ones of an internship have the same limit. */
  protected readonly brakes = [
    {
      limit: brakes['main-technology-missing'],
      text: 'te falta la tecnología principal',
    },
    {
      limit: brakes['unpaid-internship'],
      text: 'es una pasantía sin paga, o no lo aclara',
    },
    {
      limit: brakes['above-his-experience'],
      text: `te faltan ${yearsShort} años o más de los que piden`,
    },
    {
      limit: brakes['no-technologies'],
      text: 'el aviso no nombra ninguna tecnología',
    },
  ];

  private readonly dialog =
    viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  open(): void {
    const { nativeElement } = this.dialog();
    nativeElement.showModal();
    nativeElement.scrollTop = 0;
  }
}
