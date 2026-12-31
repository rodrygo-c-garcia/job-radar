import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
} from '@angular/core';
import { SCORE_RULES } from '../shared/domain/score-rules';
import { Icon, type IconName } from '../shared/icon';
import { LoadError } from '../shared/load-error';
import {
  breakable,
  caseLink,
  type FactKind,
  isCurrent,
  loadedText,
  searchFacts,
  skillLists,
} from './domain/profile-text';
import { Profile } from './profile';
import { modelName } from './domain/model-name';
import { ProfileSkeleton } from './profile-skeleton';
import { ProjectCard } from './project-card';
import { TechnologySign } from './technology-sign';

const FACT_ICONS: Record<FactKind, IconName> = {
  target: 'briefcase',
  place: 'pin',
  modality: 'house',
  years: 'medal',
  degree: 'degree',
  language: 'speech',
};

/** What the AI knows of the user, read only. */
@Component({
  selector: 'app-profile-page',
  imports: [Icon, LoadError, ProfileSkeleton, ProjectCard, TechnologySign],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './profile-page.html',
  styleUrl: './profile-page.css',
})
export class ProfilePage {
  protected readonly source = inject(Profile);

  protected readonly applyScore = SCORE_RULES.minimums.apply;
  protected readonly factIcons = FACT_ICONS;
  protected readonly isCurrent = isCurrent;
  protected readonly breakable = breakable;
  protected readonly known = computed(() => {
    const reading = this.source.last();
    if (!reading) return null;
    const { profile, caseUrls, loadedAt, analysis, minimumAlertScore } =
      reading.value;
    return {
      analysis,
      modelName: modelName(analysis.model),
      minimumScore: minimumAlertScore,
      loaded: loadedAt && loadedText(loadedAt, reading.at),
      profile: profile && {
        ...profile,
        skills: skillLists(profile),
        facts: searchFacts(profile),
        projects: profile.cases.map((project) => ({
          project,
          url: caseLink(caseUrls, project.id),
        })),
      },
    };
  });

  constructor() {
    // The header already asks for it when the panel opens here.
    if (!this.source.isLoading()) this.source.refresh();
  }
}
