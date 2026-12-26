import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
} from '@angular/core';
import {
  linePath,
  type RowBox,
  sharedLines,
  tapeY,
} from '../domain/score-lines';

export interface ScaleRow {
  id: number;
  score: number | null;
  element: HTMLElement;
}

interface Layout {
  height: number;
  boxes: ReadonlyMap<number, RowBox>;
}

const TAPE_WIDTH = 104;
/** From the tape to the rows. */
const GAP_WIDTH = 110;
const SCORES = Array.from({ length: 101 }, (_, score) => score);
const TENS = SCORES.filter((score) => score % 10 === 0);
/** The lowest scores of "Podés intentar" and "Aplicá ya". */
const LEVEL_STARTS = [50, 75];

/** The yellow tape from 0 to 100, with a line from each score to its rows. */
@Component({
  selector: 'app-score-scale',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './score-scale.html',
  styleUrl: './score-scale.css',
  host: { 'aria-hidden': 'true' },
})
export class ScoreScale {
  /** In the order of the page. */
  readonly rows = input.required<readonly ScaleRow[]>();
  /** The row under the pointer or with the focus. */
  readonly activeId = input<number | null>(null);

  protected readonly tapeWidth = TAPE_WIDTH;
  protected readonly width = TAPE_WIDTH + GAP_WIDTH;
  protected readonly layout = signal<Layout>({ height: 0, boxes: new Map() });

  protected readonly ticks = computed(() => this.ticksAt(SCORES, tickLength));
  protected readonly boldTicks = computed(() => this.ticksAt(TENS, tickLength));
  protected readonly levelMarks = computed(() =>
    this.ticksAt(LEVEL_STARTS, () => TAPE_WIDTH / 2),
  );
  protected readonly numbers = computed(() =>
    TENS.map((score) => ({
      score,
      y: tapeY(score, this.layout().height),
    })),
  );

  protected readonly lines = computed(() => {
    const { height, boxes } = this.layout();
    return sharedLines(this.rows()).map(({ score, ids }) => {
      const y = tapeY(score, height);
      const rows = ids.flatMap((id) => boxes.get(id) ?? []);
      return { ids, y, path: linePath(y, rows, GAP_WIDTH) };
    });
  });

  private readonly host =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    // Any row can change its height: a font that arrives, a narrower window.
    const observer = new ResizeObserver(() => this.measure());
    inject(DestroyRef).onDestroy(() => observer.disconnect());

    afterRenderEffect({
      read: () => {
        const elements = this.rows().map(({ element }) => element);
        observer.disconnect();
        for (const element of [this.host, ...elements]) {
          observer.observe(element);
        }
        this.measure();
      },
    });
  }

  private measure(): void {
    const { top, height } = this.host.getBoundingClientRect();
    const boxes = new Map(
      this.rows().map(({ id, element }) => {
        const box = element.getBoundingClientRect();
        return [id, { top: box.top - top, height: box.height }];
      }),
    );
    this.layout.set({ height, boxes });
  }

  /** One path with all of them, from the right side of the tape. */
  private ticksAt(
    scores: readonly number[],
    lengthOf: (score: number) => number,
  ): string {
    const { height } = this.layout();
    return scores
      .map((score) => {
        const y = tapeY(score, height);
        return `M${TAPE_WIDTH} ${y}H${TAPE_WIDTH - lengthOf(score)}`;
      })
      .join('');
  }
}

function tickLength(score: number): number {
  if (score % 10 === 0) return 42;
  return score % 5 === 0 ? 28 : 16;
}
