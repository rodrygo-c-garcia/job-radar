import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
} from '@angular/core';

@Component({
  selector: 'app-load-error',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p role="alert">{{ message() }}</p>
    <button class="button caps" type="button" (click)="retry.emit()">
      Reintentar
    </button>
  `,
  styles: `
    :host {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 12px 24px;
      margin-bottom: 10px;
      padding: 20px 24px 20px 32px;
      border: 1px solid var(--line);
      border-radius: var(--radius-card);
      background: var(--card);
    }

    p {
      flex: 1 1 18rem;
      font-size: 1.125rem;
    }
  `,
})
export class LoadError {
  readonly message = input.required<string>();
  readonly retry = output();
}
