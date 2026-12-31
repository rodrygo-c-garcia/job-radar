import { describe, expect, it } from 'vitest';
import { signOf } from '../../shared/domain/technologies';
import { modelName } from './model-name';

describe('modelName', () => {
  it.each([
    ['gemini-3.5-flash-lite', 'Gemini 3.5 Flash Lite'],
    ['models/gemini-3.5-pro', 'Gemini 3.5 Pro'],
    ['some_model', 'Some Model'],
    ['', ''],
  ])('writes %s as people do', (id, name) => {
    expect(modelName(id)).toBe(name);
  });

  it('is a name whose logo is known', () => {
    expect(signOf(modelName('gemini-3.5-flash-lite')).logo).toBe('gemini');
    // Another AI has the icon of its kind.
    expect(signOf(`${modelName('some-model')} IA`)).toEqual({
      logo: null,
      kind: 'ai',
    });
  });
});
