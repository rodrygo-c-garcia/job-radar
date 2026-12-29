import { describe, expect, it } from 'vitest';
import { namesIn, splitTechnologies } from './highlight';

/** The text with its technologies between brackets. */
const mark = (text: string, names: string[] = []) =>
  splitTechnologies(text, names)
    .map((part) => (part.isTechnology ? `[${part.text}]` : part.text))
    .join('');

describe('splitTechnologies', () => {
  it('finds the technologies of a reason, and nothing else', () => {
    expect(
      mark(
        'Tenés experiencia sólida en TypeScript, React, Next.js y PostgreSQL, ' +
          'además de cumplir con varios puntos deseables como multi-tenant y ' +
          'WhatsApp. Lo único que te falta es Supabase.',
        ['WhatsApp'],
      ),
    ).toBe(
      'Tenés experiencia sólida en [TypeScript], [React], [Next.js] y ' +
        '[PostgreSQL], además de cumplir con varios puntos deseables como ' +
        'multi-tenant y [WhatsApp]. Lo único que te falta es [Supabase].',
    );
  });

  it.each([
    ['Usás Spring Boot y Spring', 'Usás [Spring Boot] y [Spring]'],
    ['JavaScript no es Java', '[JavaScript] no es [Java]'],
    ['Con java, JAVA o Java.', 'Con [java], [JAVA] o [Java].'],
    ['C#/.NET y C++', '[C#]/[.NET] y [C++]'],
    ['ASP.NET Core', '[ASP.NET] Core'],
    ['Subís a AWS (S3)', 'Subís a [AWS] ([S3])'],
    ['Node.js, no node_modules', '[Node.js], no node_modules'],
    ['HTML5 y CSS3', '[HTML5] y [CSS3]'],
  ])('marks whole words in "%s"', (text, marked) => {
    expect(mark(text)).toBe(marked);
  });

  it('takes a name with any sign, without failing', () => {
    expect(mark('Usás AI-assisted tools', ['AI-assisted tools'])).toBe(
      'Usás [AI-assisted tools]',
    );
    for (const sign of '\\^$.*+?()[]{}|/-&~#@!%:;=<>"\'`_,') {
      const name = `Uno${sign}Dos`;
      expect(mark(`Con ${name} hoy`, [name])).toBe(`Con [${name}] hoy`);
    }
  });

  it('takes common words only as they are written for a technology', () => {
    expect(mark('Go y REST en C', ['Go', 'C'])).toBe('[Go] y [REST] en [C]');
    expect(mark('El rest es c y go, servicio express', ['Go', 'C'])).toBe(
      'El rest es c y go, servicio express',
    );
    expect(mark('Express en primavera, spring', ['Spring'])).toBe(
      '[Express] en primavera, spring',
    );
  });

  it.each([
    'La nube, las pruebas y los datos importan.',
    'Te piden una API con buenas prácticas de CI.',
    'Nada que ver con Javanés, Gitano ni Reactivo.',
    '',
  ])('leaves "%s" as it is', (text) => {
    expect(mark(text)).toBe(text);
  });

  it('gives back every character, also of a hostile text', () => {
    const text = '<b>Java</b> $& (.*) [Docker]\n  React ';
    const parts = splitTechnologies(text, ['(.*)', '', '$&']);
    expect(parts.map((part) => part.text).join('')).toBe(text);
    expect(
      parts.filter(({ isTechnology }) => isTechnology).map((part) => part.text),
    ).toContain('Docker');
  });
});

describe('namesIn', () => {
  it.each([
    ['Supabase', ['Supabase']],
    ['Quarkus o Micronaut', ['Quarkus', 'Micronaut']],
    ['Integración con WhatsApp', ['WhatsApp']],
    ['Experiencia en Spring Cloud Gateway', ['Spring Cloud Gateway']],
    ['NestJS con Kafka', ['NestJS', 'Kafka']],
    ['CI/CD', ['CI/CD']],
    ['AWS (EC2, SQS)', ['AWS', 'EC2', 'SQS']],
    ['Conocimiento en bases de datos', []],
    ['Buenas prácticas', []],
    ['Manejo de versiones', []],
  ])('of "%s" are %j', (requirement, names) => {
    expect(namesIn(requirement)).toEqual(names);
  });
});
