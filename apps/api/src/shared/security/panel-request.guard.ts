import type { IncomingMessage } from 'node:http';
import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

/** They only read. */
const SAFE_METHODS = ['GET', 'HEAD', 'OPTIONS'];

/**
 * There is no login, so any page open in the browser could send a request that
 * changes something. A browser sends a header of its own to another site only
 * if that site allows it with CORS, which is off here, so only the panel can.
 */
@Injectable()
export class PanelRequestGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { method = '', headers } = context
      .switchToHttp()
      .getRequest<IncomingMessage>();
    if (SAFE_METHODS.includes(method) || headers['x-job-radar'] === 'panel') {
      return true;
    }
    throw new ForbiddenException(
      'A request that changes something needs the header X-Job-Radar: panel',
    );
  }
}
