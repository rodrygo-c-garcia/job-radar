import { inject } from '@angular/core';
import { Router } from '@angular/router';

/**
 * Changes the filters that the URL has, and keeps the others. An empty one goes
 * away.
 */
export function injectFilterAddress() {
  const router = inject(Router);
  return (
    change: Readonly<Record<string, string>>,
    // Going back would undo a search letter by letter.
    replaceUrl = Object.keys(change).join() === 'q',
  ): Promise<boolean> =>
    router.navigate([], {
      queryParams: Object.fromEntries(
        Object.entries(change).map(([name, value]) => [name, value || null]),
      ),
      queryParamsHandling: 'merge',
      replaceUrl,
    });
}
