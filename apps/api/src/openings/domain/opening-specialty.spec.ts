import { describe, expect, it } from 'vitest';
import { isOfHisSpecialty } from './opening-specialty.js';

describe('isOfHisSpecialty', () => {
  it.each([
    'Data Scientist Senior',
    'Ingeniero de Datos ETL y AWS',
    'Administrador de Base de Datos Oracle',
    'Analista de BI',
    'Ingeniero/a MLOps y Machine Learning',
    'DESARROLLADOR FLUTTER',
    'iOS Developer',
    'Desarrollador Móvil y Multiplataforma',
    'Desarrollador Salesforce Senior',
    'OutSystems Developer',
    'Programador - COBOL',
    'Senior .NET Developer',
    'Desarrollador ASP.NET',
  ])('is not with "%s"', (title) => {
    expect(isOfHisSpecialty({ title })).toBe(false);
  });

  it.each([
    'Desarrollador Backend',
    'Desarrollador Python',
    // DevOps and cloud can be his.
    'DevOps Engineer (AWS)',
    'Cloud Technical Lead',
    'Desarrollador(a) de Software (SAP B1)',
    'AI Engineer',
    // Something of his next to another specialty.
    'Desarrollador Java con Oracle',
    'Full Stack .NET y React',
    'Desarrollador Mobile React Native',
    'Ingeniero de Software, Data Platform',
    'Tech Lead de Datos',
    'Analista de Sistemas y Base de Datos',
    // Parts of other words.
    'Desarrollador de Internet Banking',
    'Encargado de Movilidad',
  ])('can be with "%s"', (title) => {
    expect(isOfHisSpecialty({ title })).toBe(true);
  });
});
