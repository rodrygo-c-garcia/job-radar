import { signal } from '@angular/core';

interface Change<V> {
  value: V;
  /** Sends it, and gives what the API has then. Null when it fails. */
  save: (value: V) => Promise<V | null>;
  /** When the last change of the key could not be saved. */
  onFailure?: () => void;
}

interface Entry<V> extends Change<V> {
  /** The last one that the API has. `value` is on the screen before that. */
  confirmed: V;
  /** It grows with every change, to know the last one. */
  revision: number;
  /** Null while a change is on its way. */
  settledAt: number | null;
}

/**
 * Values of the API that the user changes. A change shows at once and goes back
 * if the API fails. Those of one key are sent one at a time, so they never
 * arrive in another order, and only the last one of the waiting ones is sent.
 */
export class SavedChanges<K, V> {
  private readonly entries = signal<ReadonlyMap<K, Entry<V>>>(new Map());
  /** Tells whether a change was saved before or after a reading started. */
  private clock = 0;

  /** The value of a key, from the one that was read. */
  of(key: K, read: V): V {
    const entry = this.entries().get(key);
    return entry ? entry.value : read;
  }

  isSaving(key: K): boolean {
    return this.entries().get(key)?.settledAt === null;
  }

  /** Ends when this change, or a later one that replaced it, has an answer. */
  async change(key: K, read: V, change: Change<V>): Promise<void> {
    const entry = this.entries().get(key);
    this.write(key, {
      ...change,
      confirmed: entry ? entry.confirmed : read,
      revision: (entry?.revision ?? 0) + 1,
      settledAt: null,
    });
    // The one that is being sent goes on with this one when it ends.
    if (entry?.settledAt !== null) await this.send(key);
  }

  /** Call it before asking the API, and give its answer to the next ones. */
  startReading(): number {
    return this.clock;
  }

  /** All was read: the API knows more than the settled changes. */
  forget(reading: number): void {
    this.entries.update(
      (entries) =>
        new Map([...entries].filter(([, entry]) => isNewer(entry, reading))),
    );
  }

  /** One value was read, and the rest that is on memory may be older. */
  learn(key: K, value: V, reading: number): void {
    const entry = this.entries().get(key);
    if (entry && isNewer(entry, reading)) return;
    this.write(key, {
      value,
      confirmed: value,
      revision: 0,
      settledAt: reading,
      save: () => Promise.resolve(value),
    });
  }

  private async send(key: K): Promise<void> {
    for (;;) {
      const sent = this.entries().get(key);
      if (!sent) return;
      const saved = await sent.save(sent.value);
      const entry = this.entries().get(key) ?? sent;
      const confirmed = saved ?? entry.confirmed;
      if (entry.revision !== sent.revision) {
        this.write(key, { ...entry, confirmed });
        continue;
      }
      this.write(key, {
        ...entry,
        value: confirmed,
        confirmed,
        settledAt: ++this.clock,
      });
      if (saved === null) entry.onFailure?.();
      return;
    }
  }

  private write(key: K, entry: Entry<V>): void {
    this.entries.update((entries) => new Map(entries).set(key, entry));
  }
}

function isNewer<V>({ settledAt }: Entry<V>, reading: number): boolean {
  return settledAt === null || settledAt > reading;
}
