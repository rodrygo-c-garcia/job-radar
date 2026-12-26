import { describe, expect, it } from 'vitest';
import { classifyTopic, type OpeningTopic } from './opening-topic.js';

const topicOf = (title: string, description = 'Texto inventado.') =>
  classifyTopic({ title, description });

describe('classifyTopic', () => {
  it.each<[OpeningTopic, string]>([
    ['development', 'DESARROLLADOR DE SOFTWARE'],
    ['development', 'ANALISTA PROGRAMADOR FULL STACK'],
    ['development', 'Desarrollador(a) Backend'],
    ['development', 'Programadora web'],
    ['development', 'FRONT-END SENIOR'],
    ['development', 'Mobile Developer'],
    ['development', 'INGENIERO(A) DE SOFTWARE'],
    ['development', 'Software Engineer'],
    ['development', 'Ingeniero DevOps'],
    ['development', 'Site Reliability Engineer'],
    ['development', 'JEFE DE DESARROLLO DE SISTEMAS'],
    ['development', 'DESARROLLADOR JAVA PARA SISTEMA DE VENTAS'],
    ['qa', 'ANALISTA DE PRUEBAS Y CALIDAD DE SOFTWARE'],
    ['qa', 'Ingeniero QA'],
    ['qa', 'TESTER DE SOFTWARE'],
    ['data', 'ANALISTA DE DESARROLLO DATOS E INTELIGENCIA ARTIFICIAL'],
    ['data', 'Data Engineer'],
    ['data', 'Científico(a) de datos'],
    ['data', 'Machine Learning Engineer'],
    ['data', 'ESPECIALISTA EN IA'],
    ['data', 'ADMINISTRADOR(A) DE BASE DE DATOS'],
  ])('takes as %s the title "%s"', (topic, title) => {
    expect(topicOf(title)).toBe(topic);
  });

  it.each([
    'RESPONSABLE DE PROGRAMA DE DESARROLLO E IMPULSO COMERCIAL',
    'RESPONSABLE DE PROGRAMA DE CAPACITACIÓN Y DESARROLLO COMERCIAL',
    'SC – BASE DE DATOS – 2026 AUXILIAR NACIONAL DE ACTIVOS FIJOS FIDEICOMISOS (TEMPORAL 3 MESES)',
    'PROGRAMA DE PASANTIAS PLATAFORMA',
    'ON -353- 2026 JEFE NACIONAL DE AUDITORÍA DE AUDITORÍA  DE TECNOLOGÍA Y SEGURIDAD DE LA INFORMACIÓN (AMPLIACIÓN)',
    'ADMINISTRADOR DE SISTEMAS CRÍTICOS',
    'GESTOR DE PORTAFOLIO DE TI',
    'ON-379-2026 PRODUCT OWNER DE ANALITICA DE DATOS E IA',
    'ASISTENTE DE PROYECTOS DE SOFTWARE',
    'DESARROLLADOR DE NEGOCIOS',
    'DESARROLLADOR(A) DE NUEVOS NEGOCIOS',
    'DESARROLLADOR DE VENTAS',
    'Business Developer',
    'SC – BASE DE DATOS – 2026 ANALISTA DE CRÉDITOS',
    'ANALISTA DE ASISTENCIA Y PARTIDAS',
    'CAJERO – BASE NIVEL NACIONAL',
  ])('takes as other the title "%s", whatever its description', (title) => {
    expect(topicOf(title)).toBe('other');
    expect(topicOf(title, 'Desarrollo de software en Angular.')).toBe('other');
  });

  describe.each([
    'ANALISTA DE SISTEMAS',
    'INGENIERO(A) DE SISTEMAS',
    'ANALISTA DE DESARROLLO',
  ])('reads the description of the ambiguous title "%s"', (title) => {
    it.each([
      'Desarrollar aplicaciones web.',
      'Diseño, desarrollo y mantenimiento de sistemas internos.',
      'Experiencia en desarrollo de software.',
      'Conocimientos de Laravel.',
    ])('and finds development in "%s"', (description) => {
      expect(topicOf(title, description)).toBe('development');
    });

    it.each([
      '',
      'Soporte a usuarios, redes y servidores.',
      'Administrar los sistemas de la empresa.',
      'Programar el mantenimiento de los sistemas.',
      'Apoyar al equipo de desarrollo de software.',
      'Interés en su desarrollo. Sistemas operativos.',
      'Desarrollo profesional, sistemas de salud.',
    ])('and finds no software in "%s"', (description) => {
      expect(topicOf(title, description)).toBe('other');
    });
  });
});
