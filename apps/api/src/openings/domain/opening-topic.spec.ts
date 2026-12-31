import { describe, expect, it } from 'vitest';
import {
  classifyTopic,
  mayBeSoftware,
  type OpeningTopic,
} from './opening-topic.js';

const topicOf = (title: string, description = 'Texto inventado.') =>
  classifyTopic({ title, description });

describe('classifyTopic of a sales job', () => {
  it.each([
    'SDR con experiencia en ventas Saas/Desarrollo de Software',
    'Ejecutivo Comercial de Desarrollo de Software',
    'Sales Manager, Software Development',
  ])('is another thing with "%s"', (title) => {
    expect(classifyTopic({ title, description: '' })).toBe('other');
    expect(
      classifyTopic({ title, description: '', category: 'development' }),
    ).toBe('other');
  });

  it.each([
    'Desarrollador de Software para Ventas',
    'Ingeniero de Software, área comercial',
  ])('is of development with "%s"', (title) => {
    expect(classifyTopic({ title, description: '' })).toBe('development');
  });
});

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
    ['qa', 'TESTER DE SOFTWARE'],
    ['qa', 'QA Tester'],
    ['qa', 'QA Automation Engineer'],
    ['qa', 'Especialista QA de software'],
    ['qa', 'QA Mobile'],
    ['qa', 'DESARROLLADOR QA'],
    ['qa', 'QA Backend'],
    ['qa', 'Analista QA de datos'],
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

  describe.each([
    'Especialista QA',
    'Asistente de QA (Quality Assurance)',
    'QUALITY ASSURANCE ANALYST',
  ])('reads the description of the QA title "%s"', (title) => {
    it.each([
      'Ejecutar pruebas de software.',
      'Velar por la calidad del software.',
      'Diseñar casos de prueba y reportarlos en Jira.',
      'Pruebas de regresión en aplicaciones web y móviles.',
      'Automatización de pruebas con Selenium.',
      'Trabajar con el equipo de desarrollo de software.',
      'Diseñar y ejecutar planes de prueba de la aplicación móvil.',
      'Asegurar la calidad de los productos de software.',
      'Testing manual y automatizado de APIs.',
      'Manual testing, bug reporting, Scrum, REST APIs.',
      'Automatizar pruebas con Appium y JMeter.',
    ])('and finds software in "%s"', (description) => {
      expect(topicOf(title, description)).toBe('qa');
    });

    it.each([
      '',
      'Control de calidad de baterías en la planta.',
      'Desarrollar e implementar el sistema de gestión de calidad.',
      'Pruebas de laboratorio a la materia prima.',
      'Manejo de software de oficina.',
      'Aplicación de normas ISO 9001 en la planta.',
    ])('and finds the quality of a product in "%s"', (description) => {
      expect(topicOf(title, description)).toBe('other');
    });
  });

  it('still takes a QA title about systems that builds software', () => {
    const title = 'ANALISTA QA DE SISTEMAS';
    expect(topicOf(title, 'Desarrollo de sistemas internos.')).toBe('qa');
    expect(topicOf(title, 'Soporte a usuarios.')).toBe('other');
  });
});

describe('classifyTopic with the category of the site', () => {
  const topicIn = (
    category: 'development' | 'data',
    title: string,
    description = 'Texto inventado.',
  ) => classifyTopic({ title, description, category });

  it.each([
    'Cloud Engineer',
    'Desarrollad@R Mobile',
    'Technical Lead IA (Cloud AWS)',
    'Arquitecto de Gobierno de APIs',
    'Analista de Sistemas',
  ])('takes it for "%s", whose words are not enough', (title) => {
    expect(topicOf(title)).toBe('other');
    expect(topicIn('development', title)).toBe('development');
    expect(topicIn('data', title)).toBe('data');
  });

  it.each<[OpeningTopic, 'development' | 'data', string]>([
    ['data', 'development', 'Data Engineer'],
    ['development', 'data', 'Backend Developer'],
    ['qa', 'development', 'QA Tester'],
  ])('still takes as %s in %s the title "%s"', (topic, category, title) => {
    expect(topicIn(category, title)).toBe(topic);
  });

  it.each([
    // Sales.
    'AI Sales Development Representative',
    'Technical Account Executive',
    'Ingeniero de Preventa Cloud',
    'Desarrollador de Ventas',
    // Support.
    'Analista de Soporte SAP',
    'Technical Support Engineer',
    'Mesa de Ayuda TI',
    // Recruiting.
    'IT Recruiter',
    'Analista de Reclutamiento TI',
    // Networks.
    'Network Engineer',
    'Arquitecto de Redes',
    // Quality that is not the one of software, as without a category.
    'Especialista QA',
    'Analista de Calidad en Planta',
  ])('does not take it for "%s", which builds no software', (title) => {
    expect(topicIn('development', title)).toBe('other');
    expect(topicIn('data', title)).toBe('other');
  });
});

describe('mayBeSoftware', () => {
  /** As a site writes a title in an address: most punctuation disappears. */
  const inAddress = (title: string) =>
    title
      .normalize('NFD')
      .replace(/[^A-Za-z0-9 -]/g, '')
      .toLowerCase()
      .replace(/[ -]+/g, '-');

  it.each([
    'DESARROLLADOR DE SOFTWARE',
    'Desarrollador/a',
    'ANALISTA/PROGRAMADOR',
    'Frontend/Backend',
    'Arquitecto/a de Software .NET',
    'Ingeniero ASP.NET',
    'Ingeniero Node.js',
    'Lider técnico',
    'ANALISTA DE PRUEBAS Y CALIDAD DE SOFTWARE',
    'Especialista QA',
    'Analista QA/QC',
    'Asistente de QA (Quality Assurance)',
    'TESTER',
    'ANALISTA DE DESARROLLO DATOS E INTELIGENCIA ARTIFICIAL',
    'ADMINISTRADOR(A) DE BASE DE DATOS',
    'Científico/a de datos',
    'DBA',
    'ANALISTA DE SISTEMAS',
    'INGENIERO(A) DE SISTEMAS',
    'Pasante de TI',
  ])('accepts "%s", whatever the company is called', (title) => {
    const companies = ['', ' Ventas y Negocios SRL', ' Centro de Datos S.A.'];
    for (const company of companies) {
      expect(mayBeSoftware(title + company)).toBe(true);
      expect(mayBeSoftware(inAddress(title + company))).toBe(true);
    }
  });

  it.each([
    'CAJERO',
    'Ejecutivo/a de Ventas',
    'ASISTENTE DE PROYECTOS DE SOFTWARE',
    'GESTOR DE PORTAFOLIO DE TI',
    'Analista de Negocios',
    'Base de datos de profesionales',
  ])('rejects "%s"', (title) => {
    expect(mayBeSoftware(inAddress(title))).toBe(false);
  });
});
