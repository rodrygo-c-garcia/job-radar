import type { HttpInterceptorFn } from '@angular/common/http';

const READS = ['GET', 'HEAD', 'OPTIONS'];

/**
 * The API refuses a change without this header, which a page of another site
 * cannot send.
 */
export const addPanelHeader: HttpInterceptorFn = (request, next) =>
  next(
    READS.includes(request.method)
      ? request
      : request.clone({ setHeaders: { 'X-Job-Radar': 'panel' } }),
  );
