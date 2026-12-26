import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { of } from 'rxjs';
import { Openings } from '../data/openings';
import { closingOf, hasClosed, postedText } from '../domain/dates';
import { LEVEL_NAMES } from '../domain/groups';
import { toNormalCase } from '../domain/normal-case';
import { placeText } from '../domain/place';
import { caseName, mostMissingFirst, statusText } from '../domain/requirements';
import { formatPoints, scoreBar } from '../domain/score-bar';
import { LoadError } from '../load-error';
import { ScoreBar } from './score-bar';

const WHOLE_NUMBER = /^\d+$/;

@Component({
  selector: 'app-opening-detail',
  imports: [LoadError, RouterLink, ScoreBar],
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

  /** Coming from the list, it is known before the API answers. */
  private readonly summary = computed(() => {
    const report = this.loaded();
    if (report === null) return null;
    if (report) return { opening: report.opening, match: report.explanation };
    return this.source.lastSeen(Number(this.id())) ?? null;
  });

  protected readonly header = computed(() => {
    const summary = this.summary();
    if (!summary) return null;
    const { opening, match } = summary;
    const now = new Date();
    return {
      title: toNormalCase(opening.title),
      companyAndPlace: [opening.company, placeText(opening)]
        .filter(Boolean)
        .join(', '),
      posted: postedText(opening.postedAt, now),
      closing: closingOf(opening, now),
      hasClosed: hasClosed(opening, now),
      url: opening.url,
      host: hostOf(opening.url),
      score: match && { number: match.score, level: LEVEL_NAMES[match.level] },
    };
  });

  protected readonly bar = computed(() => {
    const explanation = this.explanation();
    return explanation && scoreBar(explanation.groups, explanation.brakes);
  });

  /** A group that the opening does not mention is left out of the 100. */
  protected readonly isScaled = computed(() => {
    const groups = this.explanation()?.groups ?? [];
    return groups.reduce((sum, { maximum }) => sum + maximum, 0) < 100;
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

  protected readonly statusText = statusText;
  protected readonly format = formatPoints;

  constructor() {
    const title = inject(Title);
    effect(() => {
      const name = this.isUnknown()
        ? 'No encontramos esa vacante'
        : this.header()?.title;
      if (name) title.setTitle(`${name} | job-radar`);
    });
  }
}

/** "trabajito.com.bo", or nothing when the address is not valid. */
function hostOf(url: string): string {
  return URL.parse(url)?.hostname.replace(/^www\./, '') ?? '';
}
