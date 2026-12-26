import { describe, expect, it } from 'vitest';
import { findContactData } from './contact-data.js';

describe('findContactData', () => {
  it.each([
    'Escribe a ana.perez+cv@mail.example.com',
    'josé.pérez@example.com',
    '(ana@compañía.example)',
  ])('finds an email in "%s"', (text) => {
    expect(findContactData(text)).toBe('an email');
  });

  it.each([
    'Celular +591 700-00000',
    '+54 9 11 0000 0000',
    '(591) 70000000',
    'cel.70000001',
    '7000-0001',
    '700 00 001',
    '70 00 00 01',
    '3 300 0001',
  ])('finds a phone number in "%s"', (text) => {
    expect(findContactData(text)).toBe('a phone number');
  });

  it.each([
    'https://example.com/demo',
    'HTTP://localhost:3000',
    'mailto:ana',
    'www.ana-perez.example',
    'Publicado en ana-perez.dev.',
    'github.com/ana-perez',
    'ana-perez.github.io',
    'behance.net/ana-perez',
    'tienda.example.com.bo',
    't.me/anaperez',
  ])('finds a web address in "%s"', (text) => {
    expect(findContactData(text)).toBe('a web address');
  });

  it('finds the given addresses, even when they look like a product', () => {
    expect(findContactData('Hecho en anaperez.io')).toBeNull();
    expect(findContactData('Hecho en AnaPerez.io', ['anaperez.io'])).toBe(
      'a web address',
    );
  });

  it.each([
    'Node.js, Vue.js, Next.js/React y package.json',
    'ASP.NET Core, ASP.NET/C#, ADO.NET y Socket.IO/Redis',
    '@angular/core, react@18.2.0 y @nestjs/common',
    '2021 - 2024',
    '03/2021 – 12/2024',
    '2021-03 - 2024-12',
    'El 2025-12-25 a las 10:30',
    'ISO 27001:2013 y RFC 7231',
    '1 000 000 de filas, 2.500.000 filas o 10,000,000 filas',
    '99.95 % de 1500 pedidos en 24 h',
    'Terminó.Me gustó',
  ])('finds nothing in "%s"', (text) => {
    expect(findContactData(text)).toBeNull();
  });
});
