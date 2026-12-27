import { connect, createServer, type Server, type Socket } from 'node:net';

/**
 * Stands between the app and PostgreSQL. It can go silent without closing the
 * connections, like a server that freezes or a network that disappears.
 */
export class SilentProxy {
  private readonly sockets = new Set<Socket>();
  private readonly server: Server;
  private silent = false;

  constructor(target: { host: string; port: number }) {
    this.server = createServer((client) => {
      const database = connect(target);
      this.forward(client, database);
      this.forward(database, client);
    });
  }

  /** Starts listening on a free port and returns it. */
  async listen(): Promise<number> {
    await new Promise<void>((resolve) => {
      this.server.listen(0, '127.0.0.1', resolve);
    });
    const address = this.server.address();
    if (!address || typeof address === 'string') throw new Error('No port');
    return address.port;
  }

  /** Drops what arrives from now on, in both directions. */
  goSilent(): void {
    this.silent = true;
  }

  recover(): void {
    this.silent = false;
  }

  async close(): Promise<void> {
    for (const socket of this.sockets) socket.destroy();
    await new Promise((resolve) => this.server.close(resolve));
  }

  private forward(from: Socket, to: Socket): void {
    this.sockets.add(from);
    from.on('data', (data) => {
      if (!this.silent) to.write(data);
    });
    from.on('close', () => to.destroy());
    from.on('error', () => to.destroy());
  }
}
