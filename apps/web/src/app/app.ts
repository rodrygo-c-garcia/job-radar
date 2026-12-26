import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { PageMemory } from './core/page-memory';
import { Theme } from './core/theme';
import { ToastRegion } from './core/toast';
import { Profile } from './profile/profile';
import { Icon } from './shared/icon';

/** The pages of the header, and of the bar below on a phone. */
const SECTIONS = [
  { path: '/vacantes', name: 'Vacantes' },
  { path: '/fuentes', name: 'Fuentes' },
  { path: '/perfil', name: 'Perfil' },
];

/** From here the header needs its own background. */
const SCROLLED_PX = 8;

@Component({
  selector: 'app-root',
  imports: [Icon, RouterLink, RouterLinkActive, RouterOutlet, ToastRegion],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:scroll)': 'followScroll()' },
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly sections = SECTIONS;
  protected readonly theme = inject(Theme);
  protected readonly pages = inject(PageMemory);
  protected readonly profile = inject(Profile);
  protected readonly isScrolled = signal(false);
  protected readonly themeLabel = computed(() =>
    this.theme.current() === 'dark'
      ? 'Usar el tema claro'
      : 'Usar el tema oscuro',
  );

  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');

  constructor() {
    this.profile.refresh();
  }

  protected followScroll(): void {
    this.isScrolled.set(scrollY > SCROLLED_PX);
  }

  /** The address of the link alone would leave the page, because of `base`. */
  protected skipToContent(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }
}
