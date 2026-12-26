import { ApplicationRef, inject, Service, signal } from '@angular/core';
import type {
  ActivatedRouteSnapshot,
  ViewTransitionInfo,
} from '@angular/router';

/** The opening whose number moves between the list and the detail. */
@Service()
export class ScoreTransition {
  private readonly moving = signal<number | null>(null);

  readonly openingId = this.moving.asReadonly();

  private current: ViewTransitionInfo['transition'] | null = null;

  start(transition: ViewTransitionInfo['transition'], openingId: number): void {
    this.current = transition;
    this.moving.set(openingId);
    void transition.finished.finally(() => {
      if (this.current === transition) this.moving.set(null);
    });
  }
}

/** Only going from one page to another moves something. A filter does not. */
export function animateScore({ transition, from, to }: ViewTransitionInfo) {
  const left = openingIdOf(from);
  const arrived = openingIdOf(to);
  const openingId = arrived ?? left;
  if (left === arrived || openingId === null || prefersReducedMotion()) {
    transition.skipTransition();
    return;
  }
  inject(ScoreTransition).start(transition, Number(openingId));
  // The browser captures the old page next, so its row needs the name now.
  inject(ApplicationRef).tick();
}

function openingIdOf(root: ActivatedRouteSnapshot): string | null {
  let route = root;
  while (route.firstChild) route = route.firstChild;
  return route.paramMap.get('id');
}

function prefersReducedMotion(): boolean {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}
