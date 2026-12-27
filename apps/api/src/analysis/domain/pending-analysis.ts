/** The openings that are read: the same topics that send alerts. */
export const ANALYZED_TOPICS = ['development', 'data'] as const;

/** What makes an analysis different from another one. */
export interface AnalysisVersions {
  openingId: number;
  profileVersion: string;
  contentVersion: string;
}

export interface StoredVersions extends AnalysisVersions {
  /** False when the stored reading is damaged. */
  isReadable: boolean;
  /** False when it was made before the AI said how and from where. */
  hasWorkplace: boolean;
}

export interface ComparedOpening {
  id: number;
  /** Of its content now. */
  contentVersion: string;
  /** All that it has, the oldest first, so the last one is the current one. */
  analyses: readonly StoredVersions[];
}

export interface MissingAnalyses<T> {
  /** They need no request: a stored reading is also theirs. */
  reusable: { opening: T; from: AnalysisVersions }[];
  /** One request is enough for all of them. */
  unread: T[];
}

/**
 * The openings of one job, which are twins, whose current analysis is not of
 * the current profile and content. A twin that arrives later gets the reading
 * of the other one. One that was edited is read again, because nobody knows if
 * the other one says the same. A damaged reading is as if it was not there, and
 * so is one without the place, which stays stored until the new one replaces it.
 */
export function findMissing<T extends ComparedOpening>(
  job: readonly T[],
  profileVersion: string,
): MissingAnalyses<T> {
  const missing: MissingAnalyses<T> = { reusable: [], unread: [] };
  const ofJob = job.flatMap((one) => findOwn(one, profileVersion) ?? []);

  for (const opening of job) {
    const own = findOwn(opening, profileVersion);
    if (own && own === opening.analyses.at(-1)) continue;
    const wasRead = opening.analyses.some(
      (one) => isComplete(one) && one.profileVersion === profileVersion,
    );
    // Its own one is not the current one when a change was undone.
    const from = own ?? (wasRead ? undefined : ofJob[0]);
    if (from) missing.reusable.push({ opening, from });
    else missing.unread.push(opening);
  }
  return missing;
}

/** Whether it is read again only because its reading does not say the place. */
export function lacksWorkplace(
  opening: ComparedOpening,
  profileVersion: string,
): boolean {
  return opening.analyses.some(
    (one) =>
      one.isReadable &&
      !one.hasWorkplace &&
      isOfNow(one, opening, profileVersion),
  );
}

function findOwn(
  opening: ComparedOpening,
  profileVersion: string,
): AnalysisVersions | undefined {
  return opening.analyses.find(
    (one) => isComplete(one) && isOfNow(one, opening, profileVersion),
  );
}

function isComplete({ isReadable, hasWorkplace }: StoredVersions): boolean {
  return isReadable && hasWorkplace;
}

function isOfNow(
  analysis: AnalysisVersions,
  { contentVersion }: ComparedOpening,
  profileVersion: string,
): boolean {
  return (
    analysis.profileVersion === profileVersion &&
    analysis.contentVersion === contentVersion
  );
}
