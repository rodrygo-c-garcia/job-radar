import { describe, expect, it } from 'vitest';
import { distinctSigns, signOf } from './technologies';

describe('signOf', () => {
  it.each([
    ['TypeScript', 'typescript'],
    ['Node.js', 'node'],
    ['NodeJS', 'node'],
    ['Next.js 15', 'next'],
    ['JPA/Hibernate', 'hibernate'],
    ['Spring Boot', 'spring-boot'],
    ['Spring', 'spring'],
    ['Spring Security', 'spring-security'],
    ['JUnit 5', 'junit'],
    ['GitHub Actions', 'github-actions'],
    ['GitHub', 'github'],
    ['Git', 'git'],
    ['familiaridad con Kubernetes', 'kubernetes'],
    ['PostgreSQL 16', 'postgresql'],
    ['Postgres', 'postgresql'],
    ['TAILWIND CSS', 'tailwind'],
    ['C#/.NET', 'dotnet'],
    ['ASP.NET Core', 'dotnet'],
    ['Go', 'go'],
    ['Express', 'express'],
    ['Express.js', 'express'],
    ['Vue 3', 'vue'],
    ['Google Gemini', 'gemini'],
    ['Jira', 'jira'],
    ['Ionic', 'ionic'],
  ])('%s has the logo %s', (name, logo) => {
    expect(signOf(name).logo).toBe(logo);
  });

  // simple-icons does not have them, and another one would be a lie.
  it.each([
    ['Java', 'java'],
    ['Java 17', 'java'],
    ['C#', 'language'],
    ['SQL', 'database'],
    ['SQL Server', 'database'],
    ['Oracle', 'database'],
    ['JPA', 'database'],
    ['AWS S3', 'cloud'],
    ['AWS (EC2, SQS)', 'cloud'],
    ['Azure DevOps', 'cloud'],
    ['REST', 'api'],
    ['APIs REST', 'api'],
    ['SOAP', 'api'],
    ['WebSockets', 'api'],
    ['CI/CD', 'pipeline'],
    ['Pruebas automáticas', 'test'],
    ['Testcontainers', 'test'],
    ['Playwright', 'test'],
    ['Integración de LLMs', 'ai'],
    ['CAG (Cache-Augmented Generation)', 'ai'],
    ['RAG', 'ai'],
    ['Power BI', 'data'],
    ['arquitectura modular', 'practice'],
    ['Clean Code', 'practice'],
    ['TDD', 'practice'],
    ['SOLID', 'practice'],
    ['Scrum', 'practice'],
    ['hexagonal', 'practice'],
    ['multitenancy', 'practice'],
    ['microservices', 'practice'],
    ['microservicios', 'practice'],
    ['Principios de diseño', 'practice'],
    ['RestAssured', 'test'],
    ['BullMQ', 'queue'],
    ['JBoss', 'server'],
    ['JSF', 'interface'],
    ['RxJS', 'tool'],
    ['Algo que nadie conoce', 'tool'],
    ['', 'tool'],
  ])('%s has no logo, and is of the kind %s', (name, kind) => {
    expect(signOf(name)).toEqual({ logo: null, kind });
  });

  it.each([
    'Servicio express de envíos',
    'go to market',
    'Primavera (spring)?',
    'JavaScripting avanzado',
    'Reactividad',
    'Digital',
    'SAPiencia',
    'constructor',
  ])('does not see a logo inside "%s"', (name) => {
    expect(signOf(name).logo).toBeNull();
  });
});

describe('distinctSigns', () => {
  it('has each logo once, although several names share it', () => {
    expect(
      distinctSigns([
        'NestJS',
        'PostgreSQL',
        'Java',
        'PostgreSQL 16',
        'Docker',
      ]),
    ).toEqual(['NestJS', 'PostgreSQL', 'Docker']);
  });

  it('has the icons of the kinds, once each, only without any logo', () => {
    expect(distinctSigns(['Java', 'REST', 'SOAP'])).toEqual(['Java', 'REST']);
    expect(distinctSigns([])).toEqual([]);
  });
});
