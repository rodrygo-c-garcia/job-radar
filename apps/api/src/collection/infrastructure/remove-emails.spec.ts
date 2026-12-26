import { describe, expect, it } from 'vitest';
import { removeEmails } from './remove-emails.js';

describe('removeEmails', () => {
  it.each([
    'ana.perez+cv@mail.example.com',
    'josé.pérez@example.com',
    'jose\u0301@example.com',
    'muñoz@example.com',
    "ana.o'brien@example.com",
    'ana.o’brien@example.com',
    'ana@compañía.example.com',
  ])('removes the whole address %s', (email) => {
    expect(removeEmails(`Escribe a ${email}.`)).toBe('Escribe a [email].');
  });

  it('keeps the quotes around an address', () => {
    expect(removeEmails("Escribe a 'ana@example.com'")).toBe(
      "Escribe a '[email]'",
    );
  });

  it.each(['Usamos @angular/core y @nestjs/common.', 'Síguenos en @empresa'])(
    'keeps "%s"',
    (text) => {
      expect(removeEmails(text)).toBe(text);
    },
  );
});
