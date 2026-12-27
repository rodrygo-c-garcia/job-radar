import { describe, expect, it } from 'vitest';
import { serializeContent, type OpeningContent } from './opening-content.js';

const content: OpeningContent = {
  title: 'Desarrollador Java',
  company: 'Empresa Inventada',
  location: 'Cochabamba',
  remote: false,
  description: 'Texto inventado.',
};

describe('serializeContent', () => {
  // An exact text, because the stored versions are its hash.
  it('has only what the AI reads, always in the same order', () => {
    const { title, ...rest } = content;
    const opening = { id: 7, ...rest, title, closedAt: new Date() };
    expect(serializeContent(opening)).toBe(
      '{"title":"Desarrollador Java","company":"Empresa Inventada","location":"Cochabamba","remote":false,"description":"Texto inventado."}',
    );
  });

  it.each<Partial<OpeningContent>>([
    { title: 'Desarrollador Go' },
    { company: 'Otra Empresa' },
    { location: 'Santa Cruz' },
    { remote: true },
    { description: 'Texto inventado. Pide 5 años.' },
  ])('changes with %j', (change) => {
    expect(serializeContent({ ...content, ...change })).not.toBe(
      serializeContent(content),
    );
  });
});
