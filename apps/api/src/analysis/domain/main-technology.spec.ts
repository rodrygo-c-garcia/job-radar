import { describe, expect, it } from 'vitest';
import type { JobRequirement } from './job-reading.js';
import { markMain } from './main-technology.js';

const java: JobRequirement = {
  text: 'Java',
  kind: 'technology',
  importance: 'required',
  isMain: false,
  status: 'met',
  evidence: 'Java en Empresa Inventada',
};
const missing = (text: string): JobRequirement => ({
  ...java,
  text,
  status: 'missing',
  evidence: '',
});

/** The texts of the requirements that end as main. */
const mainOf = (title: string, ...requirements: JobRequirement[]): string[] =>
  markMain(requirements, title)
    .filter(({ isMain }) => isMain)
    .map(({ text }) => text);

describe('markMain', () => {
  it.each([
    ['Desarrollador Python', 'Python'],
    ['DESARROLLADOR .NET SENIOR', 'C#/.NET'],
    ['Backend Developer (Node.js)', 'NodeJS'],
    ['Desarrollador Java / Angular', 'Angular avanzado'],
    ['Desarrollador C#', 'C# o Java'],
  ])('takes as main what the title names: %s, %s', (title, text) => {
    expect(mainOf(title, missing(text), missing('Kubernetes'))).toEqual([text]);
  });

  it('keeps what the AI took as main, although the title does not name it', () => {
    const python = { ...missing('Python'), isMain: true };
    expect(mainOf('Backend Developer', python, java)).toEqual(['Python']);
  });

  it('does not take a longer name for the one of the title', () => {
    expect(mainOf('Desarrollador React', missing('React Native'))).toEqual([]);
  });

  it('never takes as main what is only desirable, although the title names it', () => {
    const sap: JobRequirement = {
      ...missing('SAP Business One'),
      importance: 'desirable',
      isMain: true,
    };
    expect(mainOf('Desarrollador SAP Business One', sap)).toEqual([]);
  });

  it('never takes as main what is not a technology', () => {
    const degree: JobRequirement = {
      ...missing('Ingeniería de Sistemas'),
      kind: 'education',
      isMain: true,
    };
    expect(mainOf('Ingeniería de Sistemas', degree)).toEqual([]);
  });

  it('leaves the missing alternative of a title when he has the other one', () => {
    const net = missing('.NET');
    expect(mainOf('Desarrollador Java o .NET', java, net)).toEqual(['Java']);
    expect(mainOf('Desarrollador Java y .NET', java, net)).toEqual([
      'Java',
      '.NET',
    ]);
    expect(mainOf('Desarrollador Java o .NET', missing('Java'), net)).toEqual([
      'Java',
      '.NET',
    ]);
  });
});
