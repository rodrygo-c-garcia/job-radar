import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ToastRegion } from './toast';
import { Toaster } from './toaster';

let fixture: ComponentFixture<ToastRegion>;
let region: HTMLElement;
let before: HTMLButtonElement;
const undoOne = vi.fn();

beforeEach(async () => {
  fixture = TestBed.createComponent(ToastRegion);
  region = fixture.nativeElement as HTMLElement;
  before = document.createElement('button');
  document.body.append(before, region);
  const toaster = TestBed.inject(Toaster);
  toaster.show('Uno', { name: 'Deshacer', run: undoOne }, 'a');
  toaster.show('Dos', { name: 'Deshacer', run: vi.fn() }, 'b');
  await fixture.whenStable();
});
afterEach(() => {
  before.remove();
  vi.clearAllMocks();
});

const messages = () =>
  [...region.querySelectorAll('.message')].map((one) =>
    one.querySelector('span')!.textContent.trim(),
  );

it('shows every message with its own button, and says only the new one', () => {
  expect(messages()).toEqual(['Uno', 'Dos']);
  expect(region.querySelectorAll('button')).toHaveLength(2);
  expect(region.getAttribute('role')).toBe('status');
  // A status is read whole without this.
  expect(region.getAttribute('aria-atomic')).toBe('false');
});

it('gives back the focus that went from one button to the other', async () => {
  const [one, two] = region.querySelectorAll('button');
  before.focus();
  two!.focus();
  one!.focus();
  one!.click();
  await fixture.whenStable();
  expect(undoOne).toHaveBeenCalledOnce();
  expect(messages()).toEqual(['Dos']);
  expect(document.activeElement).toBe(before);
});
