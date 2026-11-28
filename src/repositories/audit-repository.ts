import { createHash } from 'node:crypto';
import { asc, desc, eq, sql } from 'drizzle-orm';
import type { DbExecutor } from '@/db/client';
import { auditLog, type AuditRow } from '@/db/schema';
import type { PaymentProvider } from '@/domain/enums';

export const AUDIT_GENESIS_HASH = '0'.repeat(64);

export interface AuditEntryDto {
  strActorId: string | null;
  strEntityType: 'PAYMENT' | 'REFUND' | 'BOOKING' | 'WEBHOOK';
  strEntityId: string;
  strAction: string;
  eProvider?: PaymentProvider | null;
  curAmount?: number | null;
  strCurrency?: string | null;
  objPayload?: Record<string, unknown>;
}

/** JSON canónico (claves ordenadas) para que el hash sea determinista. */
function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value ?? null);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const arrKeys = Object.keys(value as Record<string, unknown>).sort();
  return `{${arrKeys.map((k) => `${JSON.stringify(k)}:${canonicalJson((value as Record<string, unknown>)[k])}`).join(',')}}`;
}

export function computeAuditHash(strPrevHash: string, dtOccurredAt: Date, dto: AuditEntryDto): string {
  const strMaterial = canonicalJson({
    prevHash: strPrevHash,
    occurredAt: dtOccurredAt.toISOString(),
    actorId: dto.strActorId,
    entityType: dto.strEntityType,
    entityId: dto.strEntityId,
    action: dto.strAction,
    provider: dto.eProvider ?? null,
    amount: dto.curAmount ?? null,
    currency: dto.strCurrency ?? null,
    payload: dto.objPayload ?? {},
  });
  return createHash('sha256').update(strMaterial).digest('hex');
}

/**
 * Bitácora de auditoría append-only (HC-SRS-AUD-01). Solo expone `append` y lecturas;
 * la BD bloquea UPDATE/DELETE por trigger. Cada entrada encadena el hash de la anterior.
 */
export const auditRepository = {
  async append(db: DbExecutor, dto: AuditEntryDto, dtOccurredAt: Date = new Date()): Promise<AuditRow> {
    // Serializa escritores concurrentes para mantener la cadena lineal.
    await db.execute(sql`select pg_advisory_xact_lock(727274)`);
    const [objLast] = await db.select({ hash: auditLog.hash }).from(auditLog).orderBy(desc(auditLog.id)).limit(1);
    const strPrevHash = objLast?.hash ?? AUDIT_GENESIS_HASH;
    const dtStamp = new Date(Math.floor(dtOccurredAt.getTime()));
    const strHash = computeAuditHash(strPrevHash, dtStamp, dto);
    const [row] = await db
      .insert(auditLog)
      .values({
        occurredAt: dtStamp,
        actorId: dto.strActorId,
        entityType: dto.strEntityType,
        entityId: dto.strEntityId,
        action: dto.strAction,
        provider: dto.eProvider ?? null,
        amount: dto.curAmount ?? null,
        currency: dto.strCurrency ?? null,
        payload: dto.objPayload ?? {},
        prevHash: strPrevHash,
        hash: strHash,
      })
      .returning();
    if (!row) throw new Error('No se pudo registrar la auditoría.');
    return row;
  },

  async listByEntity(db: DbExecutor, strEntityType: string, strEntityId: string) {
    return db
      .select()
      .from(auditLog)
      .where(sql`${auditLog.entityType} = ${strEntityType} and ${auditLog.entityId} = ${strEntityId}`)
      .orderBy(asc(auditLog.id));
  },

  async listRecent(db: DbExecutor, nLimit = 50) {
    return db.select().from(auditLog).orderBy(desc(auditLog.id)).limit(nLimit);
  },

  /** Verifica la integridad de toda la cadena; devuelve el id de la primera entrada alterada. */
  async verifyChain(db: DbExecutor): Promise<{ bIsValid: boolean; nBrokenAtId: number | null }> {
    const arrRows = await db.select().from(auditLog).orderBy(asc(auditLog.id));
    let strPrev = AUDIT_GENESIS_HASH;
    for (const row of arrRows) {
      const strExpected = computeAuditHash(strPrev, row.occurredAt, {
        strActorId: row.actorId,
        strEntityType: row.entityType as AuditEntryDto['strEntityType'],
        strEntityId: row.entityId,
        strAction: row.action,
        eProvider: row.provider,
        curAmount: row.amount,
        strCurrency: row.currency,
        objPayload: row.payload,
      });
      if (row.prevHash !== strPrev || row.hash !== strExpected) return { bIsValid: false, nBrokenAtId: row.id };
      strPrev = row.hash;
    }
    return { bIsValid: true, nBrokenAtId: null };
  },

  async findById(db: DbExecutor, nId: number) {
    const [row] = await db.select().from(auditLog).where(eq(auditLog.id, nId)).limit(1);
    return row ?? null;
  },
};
