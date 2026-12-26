import type { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'vacantes' },
  {
    path: 'vacantes',
    title: 'Vacantes | Job Radar',
    loadComponent: () =>
      import('./openings/desk/desk').then((file) => file.Desk),
  },
  {
    path: 'vacantes/:id',
    title: 'Vacante | Job Radar',
    loadComponent: () =>
      import('./openings/detail/opening-detail').then(
        (file) => file.OpeningDetail,
      ),
  },
  {
    path: 'fuentes',
    title: 'Fuentes | Job Radar',
    loadComponent: () =>
      import('./sources/sources-page').then((file) => file.SourcesPage),
  },
  {
    path: 'perfil',
    title: 'Perfil | Job Radar',
    loadComponent: () =>
      import('./profile/profile-page').then((file) => file.ProfilePage),
  },
  { path: '**', redirectTo: 'vacantes' },
];
