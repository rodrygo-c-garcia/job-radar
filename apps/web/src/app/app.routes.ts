import type { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'vacantes' },
  {
    path: 'vacantes',
    title: 'Vacantes | job-radar',
    loadComponent: () =>
      import('./openings/list/opening-list').then((file) => file.OpeningList),
  },
  {
    path: 'vacantes/:id',
    title: 'Vacante | job-radar',
    loadComponent: () =>
      import('./openings/detail/opening-detail').then(
        (file) => file.OpeningDetail,
      ),
  },
  { path: '**', redirectTo: 'vacantes' },
];
