import {
  afterNextRender,
  DOCUMENT,
  inject,
  Injector,
  Service,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';

interface PageState {
  scroll: number;
  /** The id of the element with the focus. */
  focusId: string;
}

/**
 * Keeps where the user was in each page. Going back, with the browser or with a
 * link, returns there. Any other page starts at its top.
 *
 * The router only restores the scroll, too late for the view transition and
 * only with the buttons of the browser.
 */
@Service()
export class PageMemory {
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly router = inject(Router);
  private readonly pages = new Map<string, PageState>();
  private previousUrl: string | null = null;
  private isHistory = false;

  constructor() {
    history.scrollRestoration = 'manual';
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart) {
        this.isHistory = event.navigationTrigger === 'popstate';
        if (this.previousUrl !== null) this.remember(this.previousUrl);
      } else if (event instanceof NavigationEnd) {
        this.arrive(event.urlAfterRedirects);
      }
    });
  }

  private remember(url: string): void {
    this.pages.set(url, {
      scroll: this.document.defaultView?.scrollY ?? 0,
      focusId: this.document.activeElement?.id ?? '',
    });
  }

  private arrive(url: string): void {
    const previousUrl = this.previousUrl;
    this.previousUrl = url;
    if (previousUrl === null) return;
    // A filter changes the list in place.
    if (pathOf(previousUrl) === pathOf(url)) return;

    const isReturn =
      this.isHistory || pathOf(previousUrl).startsWith(`${pathOf(url)}/`);
    const state = isReturn ? this.pages.get(url) : undefined;
    afterNextRender(
      { write: () => this.show(state) },
      { injector: this.injector },
    );
  }

  private show(state: PageState | undefined): void {
    this.document.defaultView?.scrollTo({
      top: state?.scroll ?? 0,
      behavior: 'instant',
    });
    const target =
      (state?.focusId && this.document.getElementById(state.focusId)) ||
      this.document.querySelector<HTMLElement>('main');
    target?.focus({ preventScroll: true });
  }
}

function pathOf(url: string): string {
  return url.split(/[?#]/)[0] ?? '';
}
