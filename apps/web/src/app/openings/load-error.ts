import { ChangeDetectionStrategy, Component, output } from '@angular/core';

@Component({
  selector: 'app-load-error',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p role="alert">
      No pudimos leer las vacantes. Fijate que la API esté corriendo.
    </p>
    <button class="button" type="button" (click)="retry.emit()">
      Reintentar
    </button>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem 1.5rem;
      padding: 1rem 0 1.5rem;
    }
  `,
})
export class LoadError {
  readonly retry = output();
}
