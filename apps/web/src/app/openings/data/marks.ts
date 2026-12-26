import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import { catchError, firstValueFrom, of } from 'rxjs';
import { SavedChanges } from '../../core/saved-changes';
import { SAVE_FAILED, Toaster } from '../../core/toaster';
import { idsOf } from '../domain/join-jobs';
import { changeMessage } from '../domain/mark';
import type { Job, Mark } from '../domain/opening';

export type MarkedJob = Pick<Job, 'opening' | 'mark' | 'sameJob'>;

/** The marks that changed since the jobs were read. */
@Service()
export class Marks {
  private readonly http = inject(HttpClient);
  private readonly toaster = inject(Toaster);
  private readonly changes = new SavedChanges<number, Mark>();

  of(job: MarkedJob): Mark {
    return this.changes.of(keyOf(job), job.mark);
  }

  /** The same jobs, with the marks of now. */
  apply(jobs: readonly Job[]): Job[] {
    return jobs.map((job) => {
      const mark = this.of(job);
      return mark === job.mark ? job : { ...job, mark };
    });
  }

  /** A change of the user, who can undo it. */
  decide(job: MarkedJob, mark: Mark): void {
    const previous = this.of(job);
    this.change(job, mark);
    this.toaster.show(changeMessage(previous.status, mark.status), {
      name: 'Deshacer',
      run: () => {
        // The API has the new mark now, and the job was read before it.
        this.change({ ...job, mark }, previous);
        this.toaster.show('Listo, quedó como antes');
      },
    });
  }

  /** The user opened it. Nobody asked for this, so its failure is not told. */
  see(job: MarkedJob): void {
    if (this.of(job).status !== 'new') return;
    this.change(job, { status: 'seen', reason: null }, () => {});
  }

  /** Call it before asking the API, and give its answer to the next ones. */
  startReading(): number {
    return this.changes.startReading();
  }

  /** All the jobs were read. */
  forget(reading: number): void {
    this.changes.forget(reading);
  }

  /** One job was read, and the list that is on memory may be older. */
  learn(job: MarkedJob, reading: number): void {
    this.changes.learn(keyOf(job), job.mark, reading);
  }

  private change(
    job: MarkedJob,
    value: Mark,
    onFailure = () => this.toaster.show(SAVE_FAILED),
  ): void {
    void this.changes.change(keyOf(job), job.mark, {
      value,
      save: (mark) => this.save(job.opening.id, mark),
      onFailure,
    });
  }

  private save(
    openingId: number,
    { status, reason }: Mark,
  ): Promise<Mark | null> {
    return firstValueFrom(
      this.http
        .put<Mark>(`/api/openings/${openingId}/mark`, { status, reason })
        .pipe(catchError(() => of(null))),
    );
  }
}

/** The same for every posting of a job. */
function keyOf(job: MarkedJob): number {
  return Math.min(...idsOf(job));
}
