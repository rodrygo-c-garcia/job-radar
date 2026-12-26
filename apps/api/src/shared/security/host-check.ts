import type { IncomingMessage, ServerResponse } from 'node:http';
import { ForbiddenException, Injectable } from '@nestjs/common';
import { HttpAdapterHost } from '@nestjs/core';

/** This computer, and `api`, which is the name of the API inside Compose. */
const OWN_HOST = /^(localhost|127\.0\.0\.1|\[::1\]|api)(:\d+)?$/i;

export function isOwnHost(host: string | undefined): boolean {
  return host !== undefined && OWN_HOST.test(host);
}

/**
 * There is no login, and a page of another site can point its own name to this
 * computer (DNS rebinding). For the browser the API is then part of that site,
 * so it could read everything. The request still says the name of the site.
 *
 * It is not a guard, because those do not see the routes that do not exist nor
 * the bodies that cannot be parsed. It goes before all that Nest registers.
 */
@Injectable()
export class HostCheck {
  constructor(adapterHost: HttpAdapterHost) {
    // At once in the app. The tests create the server after the modules.
    adapterHost.init$.subscribe(() => {
      adapterHost.httpAdapter.use(refuseOtherHosts);
    });
  }
}

function refuseOtherHosts(
  { headers }: IncomingMessage,
  _: ServerResponse,
  next: (error?: unknown) => void,
): void {
  if (isOwnHost(headers.host)) {
    next();
    return;
  }
  next(
    new ForbiddenException(
      'The API only answers to the hosts localhost, 127.0.0.1, [::1] and api',
    ),
  );
}
