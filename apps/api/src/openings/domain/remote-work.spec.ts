import { describe, expect, it } from 'vitest';
import { isRemoteWork } from './remote-work.js';

const onSite = {
  title: 'DESARROLLADOR DE SOFTWARE',
  description: 'Texto inventado.',
  location: 'LA PAZ',
  remote: false,
};

describe('isRemoteWork', () => {
  it('trusts the flag of the source', () => {
    expect(isRemoteWork(onSite)).toBe(false);
    expect(isRemoteWork({ ...onSite, remote: true })).toBe(true);
  });

  it.each([
    'Ofrecemos trabajo remoto.',
    'Modalidad remota',
    'MODALIDAD: REMOTO',
    'Modalidad presencial o remota',
    'Es un puesto 100% remoto.',
    '100% remoto',
    'Teletrabajo',
    'El trabajo es remoto',
    'This is a remote position',
    'No requiere experiencia, trabajo remoto',
    'Brindar soporte remoto.\nModalidad remota.',
  ])('accepts the description "%s"', (description) => {
    expect(isRemoteWork({ ...onSite, description })).toBe(true);
  });

  it.each([
    'Brindar soporte remoto',
    'Soporte presencial y remoto a usuarios',
    'Soporte 100% remoto a usuarios',
    'Configurar el acceso remoto',
    'Visitar agencias remotas',
    'Atender cada agencia remota',
    'El trabajo no es remoto',
    'No es remoto',
    'No ofrecemos trabajo remoto',
    'Sin opción de teletrabajo',
    'Trabajo presencial, no remoto',
  ])('rejects the description "%s"', (description) => {
    expect(isRemoteWork({ ...onSite, description })).toBe(false);
  });

  it.each([
    ['DESARROLLADOR JAVA (REMOTO)', true],
    ['DESARROLLADOR HÍBRIDO', false],
    ['DEVELOPER (REMOTE OR HYBRID)', true],
    ['DEVELOPER (HYBRID REMOTE)', false],
    ['REMOTE BACKEND DEVELOPER', true],
    ['TÉCNICO DE SOPORTE REMOTO', false],
    ['REMOTE SUPPORT TECHNICIAN', false],
    ['DESARROLLADOR (NO REMOTO)', false],
  ])('reads the title "%s" as %s', (title, expected) => {
    expect(isRemoteWork({ ...onSite, title })).toBe(expected);
  });

  it.each([
    'Modalidad de trabajo: híbrida',
    'Trabajo híbrido',
    'Dos días de home office por semana',
    'Trabajo remoto 2 días a la semana',
    'Hybrid work, with remote work on Fridays',
    'Trabajo semipresencial',
    'Modalidad presencial o híbrida',
  ])('does not take "%s" as fully remote', (description) => {
    expect(isRemoteWork({ ...onSite, description })).toBe(false);
    // The text is more exact than the flag.
    expect(isRemoteWork({ ...onSite, description, remote: true })).toBe(false);
  });

  it.each([
    'Modalidad remota o híbrida',
    'Trabajo remoto, 5 días a la semana',
    'Trabajo remoto 5 días a la semana',
    'Trabajo remoto. Desarrollar aplicaciones híbridas y nube híbrida.',
    'This is a remote position. Hybrid cloud and hybrid mobile apps.',
  ])('takes "%s" as fully remote', (description) => {
    expect(isRemoteWork({ ...onSite, description })).toBe(true);
  });

  it.each([
    'Trabajo remoto y 15 días de vacaciones',
    'Modalidad remota con 15 días hábiles de vacaciones',
    'Trabajo remoto, 20 vacation days',
    '15 días de vacaciones y trabajo remoto',
    '5 días de teletrabajo',
    '5 días de home office',
    '5 days of home office',
    'Remote job with 20 days of vacation',
    'Remote job with 15 days off',
    'Remote job, no office days',
    'Trabajo remoto y 2 días libres por tu cumpleaños',
    'Trabajo remoto, entrega en 3 días',
  ])('does not take the days of "%s" for days at the office', (description) => {
    expect(isRemoteWork({ ...onSite, description, remote: true })).toBe(true);
  });

  it.each([
    'Trabajo remoto con 2 días de oficina',
    'Trabajo remoto y 3 días a la semana en la oficina',
    'Remote work, 1 day per week at the office',
    'Remote work with two days in the office',
    'Un día de teletrabajo',
  ])('finds the days at the office of "%s"', (description) => {
    expect(isRemoteWork({ ...onSite, description, remote: true })).toBe(false);
  });

  it('reads the published place', () => {
    expect(isRemoteWork({ ...onSite, location: 'Remoto' })).toBe(true);
    expect(isRemoteWork({ ...onSite, location: 'Hybrid' })).toBe(false);
  });
});
