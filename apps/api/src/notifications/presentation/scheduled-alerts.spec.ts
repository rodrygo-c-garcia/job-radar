import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ScheduledAlerts } from './scheduled-alerts.js';

describe('ScheduledAlerts', () => {
  const sendAlerts = {
    execute: vi.fn(async () => {}),
    stop: vi.fn(async () => {}),
  };

  const warn = vi.fn();
  const logError = vi.fn();

  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(warn);
    vi.spyOn(Logger.prototype, 'error').mockImplementation(logError);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('sends what is pending at each check, and stops on shutdown', async () => {
    const scheduled = new ScheduledAlerts(sendAlerts);
    scheduled.onApplicationBootstrap();
    await scheduled.sendPending();
    await scheduled.sendPending();
    expect(sendAlerts.execute).toHaveBeenCalledTimes(2);
    expect(warn).not.toHaveBeenCalled();

    await scheduled.onModuleDestroy();
    expect(sendAlerts.stop).toHaveBeenCalledTimes(1);
  });

  it('says once that the alerts are off without settings', async () => {
    const scheduled = new ScheduledAlerts(null);
    scheduled.onApplicationBootstrap();
    await scheduled.sendPending();
    await scheduled.sendPending();
    await scheduled.onModuleDestroy();
    expect(warn.mock.calls).toEqual([
      [
        'The alerts are off: TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are not set',
      ],
    ]);
  });

  it('logs an error of the database and goes on', async () => {
    const error = new Error('no database');
    sendAlerts.execute.mockRejectedValueOnce(error);
    const scheduled = new ScheduledAlerts(sendAlerts);
    await expect(scheduled.sendPending()).resolves.toBeUndefined();
    expect(logError).toHaveBeenCalledWith(
      'The alerts stopped until the next check: no database',
      error.stack,
    );
  });
});
