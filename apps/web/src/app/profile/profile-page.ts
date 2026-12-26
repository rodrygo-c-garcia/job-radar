import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { LoadError } from '../shared/load-error';
import { loadedText, searchFacts, skillLists } from './domain/profile-text';
import { Profile } from './profile';

/** The lowest score of "Aplicá ya", as in the groups of the desk. */
const APPLY_SCORE = 75;

/** What the AI knows of the user, read only. */
@Component({
  selector: 'app-profile-page',
  imports: [LoadError],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './profile-page.html',
  styleUrl: './profile-page.css',
})
export class ProfilePage {
  protected readonly source = inject(Profile);

  protected readonly applyScore = APPLY_SCORE;
  protected readonly known = computed(() => {
    const reading = this.source.last();
    if (!reading) return null;
    const { profile, loadedAt, analysis, minimumAlertScore } = reading.value;
    return {
      analysis,
      minimumScore: minimumAlertScore,
      loaded: loadedAt && loadedText(loadedAt, reading.at),
      profile: profile && {
        ...profile,
        skillLists: skillLists(profile),
        facts: searchFacts(profile),
      },
    };
  });

  constructor() {
    // The header already asks for it when the panel opens here.
    if (!this.source.isLoading()) this.source.refresh();
  }
}
