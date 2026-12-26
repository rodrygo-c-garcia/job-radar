import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from '@angular/core';
import { splitTechnologies } from './domain/highlight';

/** A text of the AI with its technologies in bold. It is never read as HTML. */
@Component({
  selector: 'app-technology-text',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (part of parts(); track $index) {
      @if (part.isTechnology) {
        <strong>{{ part.text }}</strong>
      } @else {
        <span>{{ part.text }}</span>
      }
    }
  `,
  styles: `
    strong {
      color: var(--ink);
      font-weight: 650;
    }
  `,
})
export class TechnologyText {
  readonly text = input.required<string>();
  /** The ones of the job, besides the ones that the panel knows. */
  readonly names = input<readonly string[]>([]);

  protected readonly parts = computed(() =>
    splitTechnologies(this.text(), this.names()),
  );
}
