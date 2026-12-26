import { HttpClient } from '@angular/common/http';
import { inject, Service, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Toaster } from '../../core/toaster';
import { idsOf } from '../domain/join-jobs';
import { changeMessage } from '../domain/mark';
import type { Job, Mark } from '../domain/opening';

export type MarkedJob = Pick<Job, 'opening' | 'mark' | 'sameJob'>;

/** The mark of one job since the user, or a detail, said something of it. */
interface Entry {
  /** On the screen, also before the API has it. */
  shown: Mark;
  /** The last one that the API has. */
  confirmed: Mark;
  /** It grows with every change, to know the last one. */
  revision: number;
  /** Null while a change is on its way. */
  settledAt: number | null;
  /** The last change was not made by the user, so its failure is not told. */
  isQuiet: boolean;
}

/**
 * The marks that changed since the jobs were read. A change shows at once and
 * goes back if the API fails. Those of one job are sent one at a time, so they
 * never arrive in another order, and only the last one of the waiting ones is.
 */
@Service()
export class Marks {
  private readonly http = inject(HttpClient);
  private readonly toaster = inject(Toaster);
  private readonly entries = signal<ReadonlyMap<number, Entry>>(new Map());
  /** Tells whether a change was saved before or after a reading started. */
  private clock = 0;

  of(job: MarkedJob): Mark {
    return this.entries().get(keyOf(job))?.shown ?? job.mark;
  }

  /** A change of the user, who can undo it. */
  decide(job: MarkedJob, mark: Mark): void {
    const previous = this.of(job);
    this.change(job, mark, false);
    this.toaster.show(changeMessage(previous.status, mark.status), {
      name: 'Deshacer',
      run: () => {
        // The API has the new mark now, and the job was read before it.
        this.change({ ...job, mark }, previous, false);
        this.toaster.show('Listo, quedó como antes');
      },
    });
  }

  /** The user opened it. */
  see(job: MarkedJob): void {
    if (this.of(job).status !== 'new') return;
    this.change(job, { status: 'seen', reason: null }, true);
  }

  /** Call it before asking the API, and give its answer to the next ones. */
  startReading(): number {
    return this.clock;
  }

  /** All the jobs were read: the API knows more than the settled changes. */
  forget(reading: number): void {
    this.entries.update(
      (entries) =>
        new Map([...entries].filter(([, entry]) => isNewer(entry, reading))),
    );
  }

  /** One job was read, and the list that is on memory may be older. */
  learn(job: MarkedJob, reading: number): void {
    const entry = this.entries().get(keyOf(job));
    if (entry && isNewer(entry, reading)) return;
    this.write(keyOf(job), {
      shown: job.mark,
      confirmed: job.mark,
      revision: 0,
      settledAt: reading,
      isQuiet: true,
    });
  }

  private change(job: MarkedJob, shown: Mark, isQuiet: boolean): void {
    const key = keyOf(job);
    const entry = this.entries().get(key);
    this.write(key, {
      shown,
      confirmed: entry?.confirmed ?? job.mark,
      revision: (entry?.revision ?? 0) + 1,
      settledAt: null,
      isQuiet,
    });
    // The one that is being sent goes on with this one when it ends.
    if (entry?.settledAt !== null) void this.send(key, job.opening.id);
  }

  private async send(key: number, openingId: number): Promise<void> {
    for (;;) {
      const sent = this.entries().get(key);
      if (!sent) return;
      const saved = await this.save(openingId, sent.shown);
      const entry = this.entries().get(key) ?? sent;
      const confirmed = saved ?? entry.confirmed;
      if (entry.revision !== sent.revision) {
        this.write(key, { ...entry, confirmed });
        continue;
      }
      this.write(key, {
        ...entry,
        shown: confirmed,
        confirmed,
        settledAt: ++this.clock,
      });
      if (!saved && !entry.isQuiet) {
        this.toaster.show('No se pudo guardar. Probá de nuevo.');
      }
      return;
    }
  }

  /** Null when it fails. */
  private async save(
    openingId: number,
    { status, reason }: Mark,
  ): Promise<Mark | null> {
    try {
      return await firstValueFrom(
        this.http.put<Mark>(`/api/openings/${openingId}/mark`, {
          status,
          reason,
        }),
      );
    } catch {
      return null;
    }
  }

  private write(key: number, entry: Entry): void {
    this.entries.update((entries) => new Map(entries).set(key, entry));
  }
}

function isNewer({ settledAt }: Entry, reading: number): boolean {
  return settledAt === null || settledAt > reading;
}

/** The same for every posting of a job. */
function keyOf(job: MarkedJob): number {
  return Math.min(...idsOf(job));
}
