import { HttpClient } from '@angular/common/http';
import { computed, inject, Service } from '@angular/core';
import { keptReading } from '../core/kept-reading';
import type { CandidateProfile } from './domain/candidate-profile';

export interface ProfileResponse {
  /** When the API read its files. Null without a profile, as `profile`. */
  loadedAt: string | null;
  profile: CandidateProfile | null;
  /** By the id of each case. An older API does not have them. */
  caseUrls?: Record<string, string>;
  /** How to call the user, or null when it is not set. */
  displayName: string | null;
  analysis: { isOn: boolean; model: string };
  minimumAlertScore: number;
}

/** What the API knows of the user. */
@Service()
export class Profile {
  private readonly http = inject(HttpClient);
  private readonly reading = keptReading(() =>
    this.http.get<ProfileResponse>('/api/profile'),
  );

  readonly last = this.reading.last;
  readonly isLoading = this.reading.isLoading;
  readonly hasFailed = this.reading.hasFailed;
  readonly refresh = this.reading.refresh;
  readonly displayName = computed(() => this.last()?.value.displayName ?? null);
}
