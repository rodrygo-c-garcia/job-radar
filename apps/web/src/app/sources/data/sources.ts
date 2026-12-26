import { HttpClient } from '@angular/common/http';
import { computed, inject, Service } from '@angular/core';
import { keptReading } from '../../core/kept-reading';
import { lastReadText, nextReadText } from '../domain/read-times';
import type { Source } from '../domain/source';

/** The sites that the API reads. */
@Service()
export class Sources {
  private readonly http = inject(HttpClient);
  private readonly reading = keptReading(() =>
    this.http.get<Source[]>('/api/sources'),
  );

  /** Null when it is not known. */
  readonly lastRead = computed(() => this.say(lastReadText));
  readonly nextRead = computed(() => this.say(nextReadText));
  readonly refresh = this.reading.refresh;

  private say(write: typeof lastReadText): string | null {
    const reading = this.reading.last();
    return reading && write(reading.value, reading.at);
  }
}
