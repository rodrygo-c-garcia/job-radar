import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Service } from '@angular/core';
import { catchError, defer, firstValueFrom, map, of, tap } from 'rxjs';
import { keptReading } from '../../core/kept-reading';
import { SavedChanges } from '../../core/saved-changes';
import { SAVE_FAILED, Toaster } from '../../core/toaster';
import { refusalText, resultText } from '../domain/manual-read';
import { lastReadText, nextReadText } from '../domain/read-times';
import type { Source } from '../domain/source';

/** A read that the user asked for, until it ends. */
interface AskedRead {
  sourceId: string;
  /** The end of the run before it. */
  previousEnd: string | null;
}

/** The sites that the API reads. */
@Service()
export class Sources {
  private readonly http = inject(HttpClient);
  private readonly toaster = inject(Toaster);
  /** Whether each one is on. */
  private readonly switches = new SavedChanges<string, boolean>();
  private asked: AskedRead | null = null;

  private readonly reading = keptReading(() =>
    defer(() => {
      const reading = this.switches.startReading();
      return this.http.get<Source[]>('/api/sources').pipe(
        tap((sources) => {
          this.switches.forget(reading);
          this.tellResult(sources);
        }),
      );
    }),
  );

  /** With the changes of the user. Null until they are read. */
  readonly all = computed(
    () =>
      this.reading.last()?.value.map((source) => {
        const enabled = this.switches.of(source.id, source.enabled);
        return enabled === source.enabled ? source : { ...source, enabled };
      }) ?? null,
  );
  readonly isLoading = this.reading.isLoading;
  readonly hasFailed = this.reading.hasFailed;
  readonly refresh = this.reading.refresh;
  /** Until the first answer, good or bad. */
  readonly isWaiting = computed(() => !this.all() && !this.hasFailed());

  /** Null when it is not known. */
  readonly lastRead = computed(() => this.say(lastReadText));
  readonly nextRead = computed(() => this.say(nextReadText));

  isSaving(id: string): boolean {
    return this.switches.isSaving(id);
  }

  switch(source: Source, enabled: boolean): void {
    void this.save(source, enabled);
    this.toaster.show(
      enabled ? `Prendiste ${source.name}` : `Apagaste ${source.name}`,
      {
        name: 'Deshacer',
        run: () => {
          // The API has the change now, and the source was read before it.
          void this.save({ ...source, enabled }, !enabled);
          this.toaster.show('Listo, quedó como antes');
        },
      },
    );
  }

  /** Reads it now. The list tells how it goes, and then a message its result. */
  async read({ id, lastRun }: Source): Promise<void> {
    const refusal = await firstValueFrom(
      this.http.post(`${urlOf(id)}/runs`, null).pipe(
        map(() => null),
        catchError((error: unknown) => of(toRefusal(error))),
      ),
    );
    if (refusal === null) {
      this.asked = { sourceId: id, previousEnd: lastRun?.finishedAt ?? null };
    } else {
      this.toaster.show(refusal);
    }
    // It cancels an older one, which would not know of this read.
    this.refresh();
  }

  private async save({ id, enabled }: Source, value: boolean): Promise<void> {
    await this.switches.change(id, enabled, {
      value,
      save: (one) =>
        firstValueFrom(
          this.http.put<Source>(urlOf(id), { enabled: one }).pipe(
            map((saved) => saved.enabled),
            catchError(() => of(null)),
          ),
        ),
      onFailure: () => this.toaster.show(SAVE_FAILED),
    });
    // Its next read and its problems change with it.
    this.refresh();
  }

  private tellResult(sources: readonly Source[]): void {
    const { asked } = this;
    const source = sources.find(({ id }) => id === asked?.sourceId);
    if (!asked || source?.isRunning) return;
    this.asked = null;
    if (source) this.toaster.show(resultText(source, asked.previousEnd));
  }

  private say(write: typeof lastReadText): string | null {
    const reading = this.reading.last();
    return reading && write(this.all() ?? [], reading.at);
  }
}

/** An id has a colon, such as "evaluar:nexocorp". */
function urlOf(id: string): string {
  return `/api/sources/${encodeURIComponent(id)}`;
}

function toRefusal(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) return refusalText(0, null);
  const seconds = Number(error.headers.get('Retry-After'));
  return refusalText(error.status, seconds || null);
}
