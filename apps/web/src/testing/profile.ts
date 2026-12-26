import type { CandidateProfile } from '../app/profile/domain/candidate-profile';

// Everything here is invented: the repository is public.

export function aProfile(
  changes: Partial<CandidateProfile> = {},
): CandidateProfile {
  return {
    target: 'Desarrolladora backend semi senior',
    yearsOfExperience: 3,
    degree: 'Ingeniería de Sistemas, titulada',
    cities: ['Santa Cruz', 'Cochabamba'],
    modalities: ['Remoto', 'Híbrido'],
    strong: ['Java', 'Spring Boot'],
    domain: ['Inventarios'],
    alsoUsed: ['Docker'],
    familiarOnly: ['Python'],
    notConfirmed: ['Kubernetes', 'AWS'],
    limits: ['Sin experiencia liderando equipos'],
    languages: { spanish: 'Nativo', english: 'Lectura técnica' },
    experience: [
      {
        role: 'Desarrolladora backend',
        company: 'Hoteles Inventados',
        dates: '2022 - 2025',
      },
    ],
    skills: [{ label: 'Backend', names: ['java', 'Hibernate'] }],
    cases: [
      {
        id: 'inventario-simple',
        name: 'Inventario Simple',
        year: '2024',
        status: 'En producción',
        summary: 'Inventario para tiendas pequeñas.',
        stack: ['Java', 'Angular'],
        planned: ['Redis'],
      },
    ],
    ...changes,
  };
}
