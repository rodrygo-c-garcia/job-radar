import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import {
  provideRouter,
  Router,
  withComponentInputBinding,
} from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app/app.routes';
import { addPanelHeader } from '../app/core/panel-header';
import type { Job, ListedOpening } from '../app/openings/domain/opening';
import type { Source } from '../app/sources/domain/source';
import { stubDialogs } from './dialog';

export const DOWN = { status: 502, statusText: 'Bad Gateway' };

/** What the desk asks for its list. */
const ANALYSES = '/api/analyses?status=all';
const OPEN = '/api/openings?status=open&topic=development,data';
const FITTING = '/api/analyses?status=open&level=apply,try';
const DECIDED = '/api/openings?status=closed&mark=interested,applied,discarded';

/** Opens the routes of the panel with an API that answers by hand. */
export async function openPanel(url: string) {
  stubDialogs();
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(withInterceptors([addPanelHeader])),
      provideHttpClientTesting(),
      provideRouter(routes, withComponentInputBinding()),
    ],
  });
  const api = TestBed.inject(HttpTestingController);
  const harness = await RouterTestingHarness.create(url);
  const page = harness.routeNativeElement?.parentElement;
  if (!page) throw new Error(`Nothing at ${url}`);
  // To have the focus, it must be in the document.
  document.body.append(page);

  const find = (selector: string, text = '') => {
    const found = [...page.querySelectorAll<HTMLElement>(selector)].find(
      (element) => element.textContent.includes(text),
    );
    if (!found) throw new Error(`No ${selector} with "${text}"`);
    return found;
  };
  const answerPage = (path: string, items: unknown[]) =>
    api.expectOne(`${path}&limit=100&offset=0`).flush(aPage(items));

  return {
    api,
    page,
    find,
    url: () => TestBed.inject(Router).url,
    settle,
    go: async (to: string) => {
      await harness.navigateByUrl(to);
      await settle();
    },
    /** Closes the page, as going to another one does. */
    leave: () => harness.fixture.destroy(),
    /** The shapes of what is on its way, all out of what is read aloud. */
    shapes: () => {
      const shapes = [...page.querySelectorAll('.skeleton')];
      const read = shapes.filter((one) => !one.closest('[aria-hidden=true]'));
      if (read.length > 0) throw new Error('A shape would be read aloud');
      return shapes.length;
    },
    /** The texts of what is there to read, with one space between parts. */
    texts: (selector: string) =>
      [...page.querySelectorAll(selector)]
        .filter((element) => !element.closest('dialog:not([open])'))
        .map((element) =>
          element.innerHTML
            .replace(/<[^>]*>/g, ' ')
            .replace(/(&nbsp;|\s)+/g, ' ')
            .trim(),
        ),
    click: async (selector: string, text = '') => {
      const element = find(selector, text);
      element.focus();
      element.click();
      await settle();
    },
    /** Answers the requests of the list, in one page each. */
    answerList: async (
      analyzed: Job[],
      { open = [], decided = [] }: { open?: Job[]; decided?: Job[] } = {},
    ) => {
      answerPage(
        ANALYSES,
        analyzed.map(({ match, ...rest }) => ({ ...match, ...rest })),
      );
      answerPage(OPEN, open.map(toOpeningItem));
      answerPage(DECIDED, decided.map(toOpeningItem));
      await settle();
    },
    /** The same for the cover, which asks only for the open ones. */
    answerOpen: async (analyzed: Job[], waiting: Job[] = []) => {
      answerPage(
        '/api/analyses?status=open',
        analyzed.map(({ match, ...rest }) => ({ ...match, ...rest })),
      );
      answerPage(OPEN, waiting.map(toOpeningItem));
      await settle();
    },
    /** What the sites publish for him, for the page of the sources. */
    answerJobs: async (openings: ListedOpening[], fitting: Job[] = []) => {
      answerPage(
        FITTING,
        fitting.map(({ match, ...rest }) => ({ ...match, ...rest })),
      );
      answerPage(OPEN, openings);
      await settle();
    },
    /** The same, when the API cannot say it. */
    failJobs: async () => {
      const [one] = api.match((request) => request.url.startsWith(FITTING));
      one?.flush('', DOWN);
      await settle();
    },
    answerSources: async (sources: Source[]) => {
      api.expectOne('/api/sources').flush(sources);
      await settle();
    },
    /** The change of a mark that waits for its answer. */
    markRequest: (id: number) => api.expectOne(`/api/openings/${id}/mark`),
  };
}

/** `GET /openings` has the opening and its marks in the same object. */
export function toOpeningItem({ opening, mark, sameJob }: Job) {
  return { ...opening, mark, sameJob };
}

/**
 * Lets a navigation or an answer reach the page. `whenStable` would also wait
 * for the requests that the test has not answered yet.
 */
export async function settle(): Promise<void> {
  for (let turn = 0; turn < 5; turn++) {
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
  }
}

export function aPage<T>(items: T[], changes = {}) {
  return { items, total: items.length, limit: 100, offset: 0, ...changes };
}
