import { describe, expect, it } from 'vitest';
import { toNormalCase } from './normal-case.js';

describe('toNormalCase', () => {
  // As the sites publish them.
  it.each([
    ['DESARROLLADOR DE SOFTWARE', 'Desarrollador de Software'],
    ['ANALISTA PROGRAMADOR FULL STACK', 'Analista Programador Full Stack'],
    [
      'ANALISTA DE PRUEBAS Y CALIDAD DE SOFTWARE',
      'Analista de Pruebas y Calidad de Software',
    ],
    [
      'ANALISTA DE DESARROLLO DATOS E INTELIGENCIA ARTIFICIAL',
      'Analista de Desarrollo Datos e Inteligencia Artificial',
    ],
    ['ANALISTA DE SISTEMAS', 'Analista de Sistemas'],
    ['SENIOR DATA ANALYST', 'Senior Data Analyst'],
    ['PASANTE DE ECOMMERCE - IA', 'Pasante de Ecommerce - IA'],
    [
      'RESPONSABLE DE PROGRAMA DE CAPACITACIÓN Y DESARROLLO COMERCIAL',
      'Responsable de Programa de Capacitación y Desarrollo Comercial',
    ],
    [
      'SC – BASE DE DATOS – 2026 AUXILIAR NACIONAL DE ACTIVOS FIJOS FIDEICOMISOS (TEMPORAL 3 MESES)',
      'SC – Base de Datos – 2026 Auxiliar Nacional de Activos Fijos Fideicomisos (Temporal 3 Meses)',
    ],
    [
      'ON -353- 2026 JEFE NACIONAL DE AUDITORÍA DE AUDITORÍA  DE TECNOLOGÍA Y SEGURIDAD DE LA INFORMACIÓN (AMPLIACIÓN)',
      'ON -353- 2026 Jefe Nacional de Auditoría de Auditoría  de Tecnología y Seguridad de la Información (Ampliación)',
    ],
    [
      'ON-379-2026 PRODUCT OWNER DE ANALITICA DE DATOS E IA',
      'ON-379-2026 Product Owner de Analitica de Datos e IA',
    ],
    [
      'ADMINISTRADOR DE SISTEMAS CRÍTICOS',
      'Administrador de Sistemas Críticos',
    ],
    ['GESTOR DE PORTAFOLIO DE TI', 'Gestor de Portafolio de TI'],
    ['SANTA CRUZ DE LA SIERRA', 'Santa Cruz de la Sierra'],
    ['COCHABAMBA', 'Cochabamba'],
  ])('writes "%s" as "%s"', (text, normal) => {
    expect(toNormalCase(text)).toBe(normal);
  });

  it.each([
    ['ANALISTA QA', 'Analista QA'],
    ['ANALISTA BI/ETL', 'Analista BI/ETL'],
    ['CONSULTOR SAP ABAP', 'Consultor SAP ABAP'],
    ['DESARROLLADOR .NET / C#', 'Desarrollador .NET / C#'],
    ['INGENIERO D365', 'Ingeniero D365'],
    ['INGENIERO DEVOPS', 'Ingeniero DevOps'],
    ['DESARROLLADOR IOS / ANDROID', 'Desarrollador iOS / Android'],
    ['PROGRAMADOR JAVASCRIPT', 'Programador JavaScript'],
    ['DESARROLLADOR NESTJS', 'Desarrollador NestJS'],
  ])('keeps the acronyms and codes of "%s"', (text, normal) => {
    expect(toNormalCase(text)).toBe(normal);
  });

  it('writes the ending of a gender in lower case', () => {
    expect(toNormalCase('DESARROLLADOR(A) BACKEND')).toBe(
      'Desarrollador(a) Backend',
    );
    expect(toNormalCase('CIENTÍFICO/A DE DATOS')).toBe('Científico/a de Datos');
  });

  it('starts with a capital, also after a separator', () => {
    expect(toNormalCase('LA PAZ')).toBe('La Paz');
    expect(toNormalCase('SANTA CRUZ, LA PAZ / EL ALTO')).toBe(
      'Santa Cruz, La Paz / El Alto',
    );
  });

  it.each([
    'Desarrollador(a) Full Stack Semi Senior',
    'Especialista QA',
    'Pasante de Ecommerce - IA',
    'DESARROLLADOR(a) DE SOFTWARE',
    'santa cruz',
    'Santa Cruz',
    '2026',
    '',
  ])('does not touch "%s"', (text) => {
    expect(toNormalCase(text)).toBe(text);
  });
});
