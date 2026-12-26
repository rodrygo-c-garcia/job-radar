import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { of } from 'rxjs';
import { Icon } from '../../shared/icon';
import { LoadError } from '../../shared/load-error';
import { Marks } from '../data/marks';
import { Openings } from '../data/openings';
import { closingOf, hasClosed, postedText } from '../domain/dates';
import type { RequirementStatus } from '../domain/explanation';
import { LEVEL_NAMES } from '../domain/groups';
import { isLongTitle, toNormalCase } from '../domain/normal-case';
import { whereText } from '../domain/place';
import { caseName, mostMissingFirst, statusText } from '../domain/requirements';
import { scoreBar } from '../domain/score-bar';
import { MarkButtons } from '../marks/mark-buttons';
import { ScoreRing } from '../score-ring';
import { ScoreBar } from './score-bar';

const WHOLE_NUMBER = /^\d+$/;

const STATUS_ICONS = {
  missing: 'cross',
  partial: 'minus',
  met: 'check',
} as const satisfies Record<RequirementStatus, string>;

@Component({
  selector: 'app-opening-detail',
  imports: [Icon, LoadError, MarkButtons, RouterLink, ScoreBar, ScoreRing],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './opening-detail.html',
  styleUrl: './opening-detail.css',
})
export class OpeningDetail {
  /** From the URL, so it can be any text. */
  readonly id = input.required<string>();

  private readonly source = inject(Openings);

  protected readonly report = rxResource({
    params: () => this.id(),
    stream: ({ params: id }) =>
      WHOLE_NUMBER.test(id) ? this.source.read(Number(id)) : of(null),
  });

  protected readonly hasFailed = computed(
    () => this.report.status() === 'error',
  );
  private readonly loaded = computed(() =>
    this.report.hasValue() ? this.report.value() : undefined,
  );
  protected readonly isUnknown = computed(() => this.loaded() === null);
  protected readonly explanation = computed(() => this.loaded()?.explanation);

  /** Set when the AI has not read the opening. */
  protected readonly pending = computed(() => {
    const report = this.loaded();
    return report?.explanation === null ? report : null;
  });

  /** Coming from the desk, it is known before the API answers. */
  protected readonly job = computed(() => {
    const report = this.loaded();
    if (report === null) return null;
    return report?.job ?? this.source.lastSeen(Number(this.id()));
  });

  protected readonly header = computed(() => {
    const job = this.job();
    if (!job) return null;
    const { opening, match } = job;
    const now = new Date();
    return {
      title: toNormalCase(opening.title),
      where: whereText(opening),
      posted: postedText(opening.postedAt, now),
      closing: closingOf(opening, now),
      hasClosed: hasClosed(opening, now),
      level: match?.level ?? 'pending',
      levelName: match ? LEVEL_NAMES[match.level] : 'Sin analizar',
    };
  });

  /** One for each site that has the job. The first one is this posting. */
  protected readonly postings = computed(() => {
    const job = this.job();
    if (!job) return [];
    return [job.opening, ...job.sameJob].map(({ url }) => ({
      url,
      host: hostOf(url),
    }));
  });

  protected readonly bar = computed(() => {
    const explanation = this.explanation();
    return explanation && scoreBar(explanation.groups, explanation.brakes);
  });

  /** A group that the opening does not mention is left out of the 100. */
  protected readonly isScaled = computed(() => {
    const groups = this.explanation()?.groups ?? [];
    return (
      groups.length > 0 &&
      groups.reduce((sum, { maximum }) => sum + maximum, 0) < 100
    );
  });

  protected readonly requirements = computed(() =>
    mostMissingFirst(this.explanation()?.requirements ?? []),
  );

  protected readonly portfolioCase = computed(() => {
    const { bestCase, bestCaseUrl } = this.explanation() ?? {};
    return bestCase && bestCaseUrl
      ? { name: caseName(bestCase), url: bestCaseUrl }
      : null;
  });

  protected readonly outdated = computed(() => {
    const explanation = this.explanation();
    const { isProfileOutdated, isContentOutdated } = explanation ?? {};
    if (!isProfileOutdated && !isContentOutdated) return null;
    const what = isContentOutdated ? 'en el aviso' : 'en tu perfil';
    const text = `Este análisis es de antes de un cambio ${what}.`;
    // Only the open ones are read again.
    return this.header()?.hasClosed
      ? text
      : `${text} La IA va a leer la vacante de nuevo.`;
  });

  protected readonly isLongTitle = isLongTitle;
  protected readonly statusText = statusText;
  protected readonly statusIcons = STATUS_ICONS;

  constructor() {
    const title = inject(Title);
    const marks = inject(Marks);
    effect(() => {
      const name = this.isUnknown()
        ? 'No encontramos esa vacante'
        : this.header()?.title;
      if (name) title.setTitle(`${name} | Job Radar`);
    });
    effect(() => {
      const job = this.loaded()?.job;
      // Once for each reading, and not again if saving it fails.
      if (job) untracked(() => marks.see(job));
    });
  }
}

/** "trabajito.com.bo", or nothing when the address is not valid. */
function hostOf(url: string): string {
  return URL.parse(url)?.hostname.replace(/^www\./, '') ?? '';
}
