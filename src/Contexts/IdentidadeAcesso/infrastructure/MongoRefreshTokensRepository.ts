import { Db } from 'mongodb';
import { IRefreshTokensRepository, RefreshTokenRecord } from '../domain/IRefreshTokensRepository';

type RefreshTokenDoc = {
  _id: string;
  userId: string;
  perfil: RefreshTokenRecord['perfil'];
  referenciaId: string;
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
  revokedAt?: Date;
  replacedById?: string;
  lastUsedAt?: Date;
};

export class MongoRefreshTokensRepository implements IRefreshTokensRepository {
  constructor(private readonly db: Db) {}

  async save(record: RefreshTokenRecord): Promise<void> {
    const doc: RefreshTokenDoc = {
      _id: record.id,
      userId: record.userId,
      perfil: record.perfil,
      referenciaId: record.referenciaId,
      tokenHash: record.tokenHash,
      expiresAt: record.expiresAt,
      createdAt: record.createdAt
    };

    if (record.revokedAt) {
      doc.revokedAt = record.revokedAt;
    }

    if (record.replacedById) {
      doc.replacedById = record.replacedById;
    }

    if (record.lastUsedAt) {
      doc.lastUsedAt = record.lastUsedAt;
    }

    await this.db.collection<RefreshTokenDoc>('refresh_tokens').replaceOne({ _id: record.id }, doc, { upsert: true });
  }

  async findById(id: string): Promise<RefreshTokenRecord | null> {
    const doc = await this.db.collection<RefreshTokenDoc>('refresh_tokens').findOne({ _id: id });
    if (!doc) return null;

    return {
      id: doc._id,
      userId: doc.userId,
      perfil: doc.perfil,
      referenciaId: doc.referenciaId,
      tokenHash: doc.tokenHash,
      expiresAt: doc.expiresAt,
      createdAt: doc.createdAt,
      revokedAt: doc.revokedAt,
      replacedById: doc.replacedById,
      lastUsedAt: doc.lastUsedAt
    };
  }

  async revoke(id: string, revokedAt: Date, replacedById?: string): Promise<void> {
    await this.db.collection<RefreshTokenDoc>('refresh_tokens').updateOne(
      { _id: id, revokedAt: { $exists: false } },
      {
        $set: {
          revokedAt,
          ...(replacedById ? { replacedById } : {})
        }
      }
    );
  }

  async touch(id: string, usedAt: Date): Promise<void> {
    await this.db.collection<RefreshTokenDoc>('refresh_tokens').updateOne(
      { _id: id },
      { $set: { lastUsedAt: usedAt } }
    );
  }
}
