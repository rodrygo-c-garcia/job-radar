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
    'Modalidad de trabajo: híbrida',
    'Modalidad presencial o remota',
    'Es un puesto 100% remoto.',
    '100% remoto',
    'Teletrabajo',
    'Dos días de home office por semana',
    'El trabajo es remoto',
    'Trabajo híbrido',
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
    ['DESARROLLADOR HÍBRIDO', true],
    ['REMOTE BACKEND DEVELOPER', true],
    ['TÉCNICO DE SOPORTE REMOTO', false],
    ['REMOTE SUPPORT TECHNICIAN', false],
    ['DESARROLLADOR (NO REMOTO)', false],
  ])('reads the title "%s" as %s', (title, expected) => {
    expect(isRemoteWork({ ...onSite, title })).toBe(expected);
  });

  it('reads the published place', () => {
    expect(isRemoteWork({ ...onSite, location: 'Remoto' })).toBe(true);
  });
});
