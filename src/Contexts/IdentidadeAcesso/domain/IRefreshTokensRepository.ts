import { Perfil } from './Usuario';

export type RefreshTokenRecord = {
  id: string;
  userId: string;
  perfil: Perfil;
  referenciaId: string;
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
  revokedAt?: Date;
  replacedById?: string;
  lastUsedAt?: Date;
};

export interface IRefreshTokensRepository {
  save(record: RefreshTokenRecord): Promise<void>;
  findById(id: string): Promise<RefreshTokenRecord | null>;
  revoke(id: string, revokedAt: Date, replacedById?: string): Promise<void>;
  touch(id: string, usedAt: Date): Promise<void>;
}
