import { DestroyRef, Directive, ElementRef, inject } from '@angular/core';
import { PageMemory } from '../core/page-memory';

/**
 * The shape of the content of a page while it is on its way. What comes takes
 * its place where it is, so when the shape was seen the page does not enter
 * again.
 *
 * What only fills a gap of a page is a `.skeleton` without this. Both have
 * their look in `skeleton.css`.
 */
@Directive({
  selector: '[appSkeleton]',
  host: {
    class: 'skeleton',
    'aria-hidden': 'true',
    '(animationstart)': 'follow($event)',
  },
})
export class Skeleton {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private wasSeen = false;

  constructor() {
    const pages = inject(PageMemory);
    inject(DestroyRef).onDestroy(() => {
      if (this.wasSeen) pages.stay();
    });
  }

  /** It starts to appear after its wait. The lights inside do not count. */
  protected follow(event: Event): void {
    if (event.target === this.host.nativeElement) this.wasSeen = true;
  }
}
