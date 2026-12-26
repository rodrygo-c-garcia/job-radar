import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  viewChild,
} from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { PageMemory } from './core/page-memory';
import { Theme, THEMES, type ThemeChoice } from './core/theme';

@Component({
  selector: 'app-root',
  imports: [RouterLink, RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly theme = inject(Theme);
  protected readonly themes = THEMES;

  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');

  constructor() {
    // It listens to the router from the first page.
    inject(PageMemory);
  }

  protected choose(event: Event): void {
    this.theme.choose((event.target as HTMLSelectElement).value as ThemeChoice);
  }

  /** The address of the link alone would leave the page, because of `base`. */
  protected skipToContent(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }
}
