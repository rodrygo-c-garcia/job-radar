import {
  ChangeDetectionStrategy,
  Component,
  inject,
  signal,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { PageMemory } from '../core/page-memory';
import { Skeleton } from './skeleton';

@Component({
  imports: [Skeleton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isWaiting()) {
      <div appSkeleton><i class="shape"></i></div>
    }
  `,
})
class Page {
  readonly isWaiting = signal(true);
  readonly pages = inject(PageMemory);
}

function openPage() {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const { componentInstance: page, nativeElement } =
    TestBed.createComponent(Page);
  TestBed.tick();
  const start = (selector: string) =>
    (nativeElement as HTMLElement)
      .querySelector(selector)
      ?.dispatchEvent(new Event('animationstart', { bubbles: true }));
  const end = () => {
    page.isWaiting.set(false);
    TestBed.tick();
  };
  return { page, host: nativeElement as HTMLElement, start, end };
}

describe('Skeleton', () => {
  it('is only to be seen', () => {
    const { host } = openPage();
    expect(host.querySelector('.skeleton')?.ariaHidden).toBe('true');
  });

  it('leaves its place to what comes, which does not enter again', () => {
    const { page, start, end } = openPage();
    start('.skeleton');
    // What entered before it ends its way.
    expect(page.pages.isNew()).toBe(true);
    end();
    expect(page.pages.isNew()).toBe(false);
  });

  it('lets the page enter as always when it was not seen', () => {
    const { page, start, end } = openPage();
    // The light of a shape moves before the shape is seen.
    start('.shape');
    end();
    expect(page.pages.isNew()).toBe(true);
  });
});
