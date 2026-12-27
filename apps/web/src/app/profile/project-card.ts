import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import type { CandidateCase } from './domain/candidate-profile';
import { isLive } from './domain/profile-text';
import { distinctSigns } from '../shared/domain/technologies';
import { Icon } from '../shared/icon';
import { TechnologySign } from './technology-sign';

/** More than these would not be told apart. */
const MAX_SIGNS = 5;

/** A project of the user: what it is made with, how it goes and what it does. */
@Component({
  selector: 'app-project-card',
  imports: [Icon, TechnologySign],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './project-card.html',
  styleUrl: './project-card.css',
})
export class ProjectCard {
  readonly project = input.required<CandidateCase>();

  /** Its page in the portfolio, or null. */
  readonly url = input.required<string | null>();

  /** All the names are below, so these are only the ones to recognize. */
  protected readonly signs = computed(() =>
    distinctSigns(this.project().stack).slice(0, MAX_SIGNS),
  );
  protected readonly isLive = computed(() => isLive(this.project().status));
}
