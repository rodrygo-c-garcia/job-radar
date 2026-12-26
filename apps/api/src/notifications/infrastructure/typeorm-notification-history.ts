import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type {
  NotificationHistory,
  OpeningNotification,
} from '../application/notification-history.js';
import { NotificationEntity } from './notification.entity.js';

@Injectable()
export class TypeOrmNotificationHistory implements NotificationHistory {
  constructor(
    @InjectRepository(NotificationEntity)
    private readonly notifications: Repository<NotificationEntity>,
  ) {}

  async findNotifiedOpenings(): Promise<Set<number>> {
    const rows = await this.notifications.find({
      select: { id: true, subject: true },
      where: { kind: 'opening' },
    });
    return new Set(rows.map(({ subject }) => Number(subject)));
  }

  async saveOpenings(
    notifications: readonly OpeningNotification[],
  ): Promise<void> {
    await this.notifications
      .createQueryBuilder()
      .insert()
      .values(
        notifications.map(({ openingId, status, createdAt }) => ({
          kind: 'opening' as const,
          subject: String(openingId),
          status,
          createdAt,
        })),
      )
      .orIgnore()
      .updateEntity(false)
      .execute();
  }
}
