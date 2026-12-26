import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThan, MoreThanOrEqual, Repository } from 'typeorm';
import type {
  AttemptHistory,
  NewAttempt,
  StoredAttempt,
} from '../../application/ports/attempt-history.port.js';
import type { TokenUsage } from '../../application/ports/job-reader.port.js';
import {
  type AttemptResult,
  WORKING_RESULTS,
} from '../../domain/attempt-rules.js';
import { AttemptOrmEntity } from './attempt.orm-entity.js';

@Injectable()
export class TypeOrmAttemptHistory implements AttemptHistory {
  constructor(
    @InjectRepository(AttemptOrmEntity)
    private readonly attempts: Repository<AttemptOrmEntity>,
  ) {}

  async start(attempt: NewAttempt): Promise<number> {
    const { id } = await this.attempts.save({
      openingId: attempt.openingId,
      profileVersion: attempt.profileVersion,
      contentVersion: attempt.contentVersion,
      model: attempt.model,
      result: 'unfinished',
      attemptedAt: attempt.attemptedAt,
    });
    return id;
  }

  async finish(
    id: number,
    result: AttemptResult,
    tokens: TokenUsage | null,
  ): Promise<void> {
    await this.attempts.update(id, {
      result,
      inputTokens: tokens?.input ?? null,
      outputTokens: tokens?.output ?? null,
      thoughtTokens: tokens?.thought ?? null,
    });
  }

  find(
    openingIds: readonly number[],
    profileVersion: string,
    model: string,
  ): Promise<StoredAttempt[]> {
    return this.attempts.findBy({
      openingId: In(openingIds),
      profileVersion,
      model,
    });
  }

  async findSinceWorked(): Promise<StoredAttempt[]> {
    const worked = await this.attempts.findOne({
      select: { id: true },
      where: { result: In(WORKING_RESULTS) },
      order: { id: 'DESC' },
    });
    return this.attempts.find({
      where: { id: MoreThan(worked?.id ?? 0) },
      order: { id: 'ASC' },
    });
  }

  countSince(time: Date): Promise<number> {
    return this.attempts.countBy({ attemptedAt: MoreThanOrEqual(time) });
  }
}
