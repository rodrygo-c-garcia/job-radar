import { provideHttpClient } from '@angular/common/http';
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
import { vi } from 'vitest';
import { routes } from '../app/app.routes';
import type { ListedOpening, Opening } from '../app/openings/domain/opening';

/** Opens the routes of the panel with an API that answers by hand. */
export async function openPanel(url: string) {
  // The test browser has no layout to observe.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter(routes, withComponentInputBinding()),
    ],
  });
  const api = TestBed.inject(HttpTestingController);
  const harness = await RouterTestingHarness.create(url);
  const page = harness.routeNativeElement?.parentElement;
  if (!page) throw new Error(`Nothing at ${url}`);

  return {
    api,
    page,
    url: () => TestBed.inject(Router).url,
    settle,
    /** The texts of the elements, with one space between their parts. */
    texts: (selector: string) =>
      [...page.querySelectorAll(selector)].map((element) =>
        element.innerHTML
          .replace(/<[^>]*>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim(),
      ),
    click: async (selector: string) => {
      page.querySelector<HTMLElement>(selector)?.click();
      await settle();
    },
    /** Answers the requests of a list, in one page each. */
    answerList: async (
      openings: ListedOpening[],
      pending: Opening[] = [],
      status = 'open',
    ) => {
      const analyses = openings.map(({ opening, match }) => ({
        ...match,
        opening,
      }));
      api
        .expectOne(`/api/analyses?status=${status}&limit=100&offset=0`)
        .flush(aPage(analyses));
      if (status !== 'closed') {
        api
          .expectOne(
            '/api/openings?status=open&topic=development,data&limit=100&offset=0',
          )
          .flush(aPage(pending));
      }
      await settle();
    },
  };
}

/**
 * Lets a navigation or an answer reach the page. `whenStable` would also wait
 * for the requests that the test has not answered yet.
 */
async function settle(): Promise<void> {
  for (let turn = 0; turn < 5; turn++) {
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
  }
}

export function aPage<T>(items: T[], changes = {}) {
  return { items, total: items.length, limit: 100, offset: 0, ...changes };
}
