import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import type {
  NotificationHistory,
  OpeningNotification,
  SourceNotification,
} from '../../application/ports/notification-history.port.js';
import type { NotifiedIncident } from '../../domain/source-alerts.js';
import { NotificationOrmEntity } from './notification.orm-entity.js';

@Injectable()
export class TypeOrmNotificationHistory implements NotificationHistory {
  constructor(
    @InjectRepository(NotificationOrmEntity)
    private readonly notifications: Repository<NotificationOrmEntity>,
  ) {}

  async findNotifiedOpenings(): Promise<
    Map<number, OpeningNotification['status']>
  > {
    const rows = await this.notifications.find({
      select: { id: true, subject: true, status: true },
      where: { kind: 'opening' },
    });
    return new Map(
      rows.map(({ subject, status }) => [Number(subject), status]),
    );
  }

  async findFirstTime(): Promise<Date | null> {
    const first = await this.notifications.findOne({
      select: { id: true, createdAt: true },
      where: { kind: 'opening' },
      order: { createdAt: 'ASC' },
    });
    return first?.createdAt ?? null;
  }

  async saveOpenings(
    notifications: readonly OpeningNotification[],
  ): Promise<void> {
    await this.insert(
      notifications.map(({ openingId, status, createdAt }) => ({
        kind: 'opening',
        subject: String(openingId),
        status,
        createdAt,
      })),
    );
  }

  async findSourceNotifications(): Promise<NotifiedIncident[]> {
    const rows = await this.notifications.find({
      select: { id: true, kind: true, subject: true, status: true },
      where: { kind: In(['source-down', 'source-recovered']) },
    });
    return rows.flatMap(({ kind, subject, status }) => {
      if (kind === 'opening') return [];
      if (status === 'repeated' || status === 'left-out') return [];
      const space = subject.lastIndexOf(' ');
      return {
        kind,
        sourceId: subject.slice(0, space),
        incidentId: Number(subject.slice(space + 1)),
        status,
      };
    });
  }

  async saveSources(
    notifications: readonly SourceNotification[],
  ): Promise<void> {
    await this.insert(
      notifications.map(
        ({ kind, sourceId, incidentId, status, createdAt }) => ({
          kind,
          subject: `${sourceId} ${incidentId}`,
          status,
          createdAt,
        }),
      ),
    );
  }

  private async insert(
    rows: Omit<NotificationOrmEntity, 'id'>[],
  ): Promise<void> {
    await this.notifications
      .createQueryBuilder()
      .insert()
      .values(rows)
      .orIgnore()
      .updateEntity(false)
      .execute();
  }
}
