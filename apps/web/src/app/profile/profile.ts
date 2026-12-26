import { HttpClient } from '@angular/common/http';
import { computed, inject, Service } from '@angular/core';
import { keptReading } from '../core/kept-reading';

interface ProfileResponse {
  /** How to call the user, or null when it is not set. */
  displayName: string | null;
}

/** What the API knows of the user. */
@Service()
export class Profile {
  private readonly http = inject(HttpClient);
  private readonly reading = keptReading(() =>
    this.http.get<ProfileResponse>('/api/profile'),
  );

  readonly displayName = computed(
    () => this.reading.last()?.value.displayName ?? null,
  );
  readonly refresh = this.reading.refresh;
}
