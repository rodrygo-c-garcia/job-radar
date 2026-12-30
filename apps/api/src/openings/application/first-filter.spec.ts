import { describe, expect, it } from 'vitest';
import { applyFirstFilter } from './first-filter.js';

/** Real addresses, as their city and their title mixed with the company. */
const filter = (address: string, remote = false) => {
  const [location = '', title = ''] = address.split('/');
  return applyFirstFilter({
    title: title.replaceAll('-', ' '),
    location: location.replaceAll('-', ' '),
    country: 'BO',
    remote,
  });
};

describe('applyFirstFilter', () => {
  it.each([
    'santa-cruz/desarrolladora-full-stack-semi-senior-net-angular-tiendas-3b',
    'santa-cruz/desarrolladora-full-stack-semi-senior-nivel-intermedio-conecta-redes',
    'santa-cruz/desarrolladora-de-software-sap-b1-bpo-center',
    'santa-cruz/desarrolladora-de-software-junior-grupo-pacheco',
    'santa-cruz/programador-full-stack-batebol-sa',
    'santa-cruz/ingeniero-de-software-glow',
    'santa-cruz/arquitectoa-de-software-net-indatta',
    'santa-cruz/pasantia-en-desarrollo-de-software-glow',
    'santa-cruz/senior-data-analyst-farmacorp',
    'santa-cruz/pasante-de-ecommerce-ia-farmacorp',
    'santa-cruz/especialista-qa-batebol-sa',
    'santa-cruz/asistente-de-qa-quality-assurance-grupo-paz',
    // Ambiguous: only their description can tell.
    'santa-cruz/analista-de-sistemas-academicos-universidad-catolica-boliviana-scz',
    'santa-cruz/pasante-de-tecnologia-de-la-informacion-ti-laboratorios-terbol',
    'santa-cruz/pasante-de-desarrollo-farmaceutico-laboratorios-terbol',
    'santa-cruz/analista-de-desarrollo-del-talento-y-cultura-organizacional',
    'cochabamba/analista-de-informatica-y-sistemas-human-value',
  ])('lets %s pass', (address) => {
    expect(filter(address)).toBe('pass');
  });

  it.each([
    'santa-cruz/pasante-de-sistema-integrado-de-gestion-grupo-paz',
    'santa-cruz/base-de-datos-de-profesionales-fair-play',
    'santa-cruz/operador-de-data-center-centro-de-datos-datec',
    'santa-cruz/auxiliar-de-programacion-de-pagos-plazo-fijo-indatta',
    'santa-cruz/analista-de-procesos-conecta-redes-y-servicios-sa',
    'cochabamba/customer-support-assistant-tello-mobile',
    'cochabamba/director-corporativo-comercial-y-desarrollo-de-negocios-refaz-srl',
    'cochabamba/auxiliar-contable-digital-harbor',
  ])('leaves out %s for its topic', (address) => {
    expect(filter(address)).toBe('other-topic');
  });

  it.each([
    'la-paz/desarrollador-fronted-y-backend-bpo-center',
    'la-paz/desarrollador-full-stack-bpo-center',
    'la-paz/analista-de-datos-oficina-nacional-la-paz-idepro',
    'oruro/promotora-de-billetera-digital-oruro-grupo-lucky',
  ])('leaves out %s for its place', (address) => {
    expect(filter(address)).toBe('other-place');
  });

  it('accepts a remote job, by the source or by its words', () => {
    expect(filter('la-paz/desarrollador-java-acme', true)).toBe('pass');
    expect(filter('la-paz/desarrollador-java-remoto-acme')).toBe('pass');
    expect(filter('remoto/desarrollador-java-acme')).toBe('pass');
    expect(filter('remoto/tech-systems-job-remote-micro-1')).toBe(
      'other-topic',
    );
  });

  it('looks only at the title when the list has no place', () => {
    const listed = { location: null, country: 'BO', remote: false };
    expect(applyFirstFilter({ ...listed, title: 'Programador' })).toBe('pass');
    expect(applyFirstFilter({ ...listed, title: 'Recepcionista' })).toBe(
      'other-topic',
    );
  });

  it('leaves out a remote job for another country', () => {
    const listed = { title: 'Developer', country: 'BO', remote: true };
    expect(applyFirstFilter({ ...listed, location: 'LATAM' })).toBe('pass');
    expect(applyFirstFilter({ ...listed, location: 'Colombia' })).toBe(
      'other-place',
    );
  });

  it('believes the source that says who is accepted', () => {
    const listed = {
      title: 'Developer',
      country: 'CL',
      location: 'Chile',
      remote: true,
    };
    expect(applyFirstFilter({ ...listed, acceptedFrom: ['latam'] })).toBe(
      'pass',
    );
    expect(
      applyFirstFilter({ ...listed, location: '', acceptedFrom: ['CL'] }),
    ).toBe('other-place');
  });

  it('needs the country of an accepted city', () => {
    const developer = {
      title: 'desarrollador',
      location: 'santa cruz',
      remote: false,
    };
    expect(applyFirstFilter({ ...developer, country: 'BO' })).toBe('pass');
    expect(applyFirstFilter({ ...developer, country: 'ES' })).toBe(
      'other-place',
    );
  });
});
