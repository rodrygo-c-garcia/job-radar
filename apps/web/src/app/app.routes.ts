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
  { path: '**', redirectTo: 'vacantes' },
];
