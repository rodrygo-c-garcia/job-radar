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
    'Mode: Remote.',
    'Work Mode: Remote',
    'Work Modality: Remote',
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
    'Mode: Hybrid',
    'Experience configuring remote mode in industrial controllers.',
    'Testing the remote modality of the device',
    'Mode: not remote',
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
    ['DESARROLLADOR MOBILE HÍBRIDO (REMOTO)', true],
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
    'Hybrid work',
    'Modalidad presencial o híbrida',
  ])('does not take "%s" for remote', (description) => {
    expect(isRemoteWork({ ...onSite, description })).toBe(false);
  });

  it.each([
    'Modalidad remota o híbrida',
    'Modalidad híbrida o remota',
    'Dos días de home office por semana',
    'Trabajo remoto y 15 días de vacaciones',
    'Trabajo remoto. Aplicaciones híbridas.',
  ])('takes "%s" for remote', (description) => {
    expect(isRemoteWork({ ...onSite, description })).toBe(true);
  });

  it.each([
    'Hybrid option available for people in Santa Cruz',
    'Hybrid frameworks are a plus',
    'Modalidad híbrida',
    '3 días presenciales en La Paz',
    'No es remoto',
  ])('keeps the mark of the source with "%s"', (description) => {
    expect(isRemoteWork({ ...onSite, description, remote: true })).toBe(true);
  });

  it('reads the published place', () => {
    expect(isRemoteWork({ ...onSite, location: 'Remoto' })).toBe(true);
    expect(isRemoteWork({ ...onSite, location: 'Remoto / Híbrido' })).toBe(
      true,
    );
    expect(isRemoteWork({ ...onSite, location: 'Remote/Hybrid' })).toBe(true);
    expect(isRemoteWork({ ...onSite, location: 'Hybrid' })).toBe(false);
  });
});
