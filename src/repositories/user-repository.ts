import { and, asc, eq, gt, ilike, isNull, or, sql } from 'drizzle-orm';
import type { DbExecutor } from '@/db/client';
import { coachProfiles, passwordResetTokens, riotAccounts, studentProfiles, users } from '@/db/schema';
import type { Division, LaneRole, Tier, UserRole } from '@/domain/enums';

export interface CreateUserDto {
  strEmail: string;
  strPasswordHash: string;
  strDisplayName: string;
  eRole: UserRole;
  strLocale: string;
  strTimezone: string;
}

export const userRepository = {
  async findByEmail(db: DbExecutor, strEmail: string) {
    const [row] = await db.select().from(users).where(eq(users.email, strEmail.toLowerCase())).limit(1);
    return row ?? null;
  },

  async findById(db: DbExecutor, strUserId: string) {
    const [row] = await db.select().from(users).where(eq(users.id, strUserId)).limit(1);
    return row ?? null;
  },

  async findCoach(db: DbExecutor) {
    const [row] = await db
      .select({ user: users, profile: coachProfiles })
      .from(users)
      .innerJoin(coachProfiles, eq(coachProfiles.userId, users.id))
      .where(eq(users.role, 'COACH_ADMIN'))
      .limit(1);
    return row ?? null;
  },

  async create(db: DbExecutor, dto: CreateUserDto) {
    const [row] = await db
      .insert(users)
      .values({
        email: dto.strEmail.toLowerCase(),
        passwordHash: dto.strPasswordHash,
        displayName: dto.strDisplayName,
        role: dto.eRole,
        locale: dto.strLocale,
        timezone: dto.strTimezone,
      })
      .returning();
    if (!row) throw new Error('No se pudo crear el usuario.');
    if (dto.eRole === 'STUDENT') {
      await db.insert(studentProfiles).values({ userId: row.id }).onConflictDoNothing();
    }
    return row;
  },

  async updateProfile(
    db: DbExecutor,
    strUserId: string,
    dto: { strDisplayName?: string; strAvatarUrl?: string | null; strBio?: string | null; strTimezone?: string; strLocale?: string },
  ) {
    const [row] = await db
      .update(users)
      .set({
        ...(dto.strDisplayName !== undefined && { displayName: dto.strDisplayName }),
        ...(dto.strAvatarUrl !== undefined && { avatarUrl: dto.strAvatarUrl }),
        ...(dto.strBio !== undefined && { bio: dto.strBio }),
        ...(dto.strTimezone !== undefined && { timezone: dto.strTimezone }),
        ...(dto.strLocale !== undefined && { locale: dto.strLocale }),
        updatedAt: new Date(),
      })
      .where(eq(users.id, strUserId))
      .returning();
    return row ?? null;
  },

  async updatePassword(db: DbExecutor, strUserId: string, strPasswordHash: string) {
    await db.update(users).set({ passwordHash: strPasswordHash, updatedAt: new Date() }).where(eq(users.id, strUserId));
  },

  async getStudentProfile(db: DbExecutor, strUserId: string) {
    const [row] = await db.select().from(studentProfiles).where(eq(studentProfiles.userId, strUserId)).limit(1);
    return row ?? null;
  },

  async upsertStudentProfile(
    db: DbExecutor,
    strUserId: string,
    dto: {
      eTargetTier?: Tier | null;
      eTargetDivision?: Division | null;
      eMainRole?: LaneRole | null;
      eCurrentTier?: Tier | null;
      eCurrentDivision?: Division | null;
      nCurrentLp?: number | null;
      dtRankSyncedAt?: Date;
    },
  ) {
    const objValues = {
      ...(dto.eTargetTier !== undefined && { targetTier: dto.eTargetTier }),
      ...(dto.eTargetDivision !== undefined && { targetDivision: dto.eTargetDivision }),
      ...(dto.eMainRole !== undefined && { mainRole: dto.eMainRole }),
      ...(dto.eCurrentTier !== undefined && { currentTier: dto.eCurrentTier }),
      ...(dto.eCurrentDivision !== undefined && { currentDivision: dto.eCurrentDivision }),
      ...(dto.nCurrentLp !== undefined && { currentLp: dto.nCurrentLp }),
      ...(dto.dtRankSyncedAt !== undefined && { rankSyncedAt: dto.dtRankSyncedAt }),
    };
    const [row] = await db
      .insert(studentProfiles)
      .values({ userId: strUserId, ...objValues })
      .onConflictDoUpdate({ target: studentProfiles.userId, set: objValues })
      .returning();
    return row ?? null;
  },

  /** Listado/búsqueda de alumnos para el coach (HC-SRS-DASHC-03). */
  async searchStudents(db: DbExecutor, strQuery: string | undefined, nLimit = 50) {
    const strPattern = strQuery ? `%${strQuery.replace(/[%_]/g, '')}%` : undefined;
    return db
      .select({ user: users, profile: studentProfiles, riot: riotAccounts })
      .from(users)
      .leftJoin(studentProfiles, eq(studentProfiles.userId, users.id))
      .leftJoin(riotAccounts, eq(riotAccounts.userId, users.id))
      .where(
        and(
          eq(users.role, 'STUDENT'),
          strPattern
            ? or(
                ilike(users.displayName, strPattern),
                ilike(users.email, strPattern),
                ilike(riotAccounts.gameName, strPattern),
              )
            : undefined,
        ),
      )
      .orderBy(asc(users.displayName))
      .limit(nLimit);
  },

  async countStudents(db: DbExecutor) {
    const [row] = await db.select({ n: sql<number>`count(*)::int` }).from(users).where(eq(users.role, 'STUDENT'));
    return row?.n ?? 0;
  },
};

export const riotAccountRepository = {
  async findByUser(db: DbExecutor, strUserId: string) {
    const [row] = await db.select().from(riotAccounts).where(eq(riotAccounts.userId, strUserId)).limit(1);
    return row ?? null;
  },
  async findByPuuid(db: DbExecutor, strPuuid: string) {
    const [row] = await db.select().from(riotAccounts).where(eq(riotAccounts.puuid, strPuuid)).limit(1);
    return row ?? null;
  },
  async upsert(
    db: DbExecutor,
    dto: {
      strUserId: string;
      strPuuid: string;
      strGameName: string;
      strTagLine: string;
      strPlatform: string;
      strRegion: string;
      eLinkedVia: 'RSO' | 'RIOT_ID';
    },
  ) {
    const objValues = {
      puuid: dto.strPuuid,
      gameName: dto.strGameName,
      tagLine: dto.strTagLine,
      platform: dto.strPlatform,
      region: dto.strRegion,
      linkedVia: dto.eLinkedVia,
      linkedAt: new Date(),
    };
    const [row] = await db
      .insert(riotAccounts)
      .values({ userId: dto.strUserId, ...objValues })
      .onConflictDoUpdate({ target: riotAccounts.userId, set: objValues })
      .returning();
    return row ?? null;
  },
  async deleteByUser(db: DbExecutor, strUserId: string) {
    await db.delete(riotAccounts).where(eq(riotAccounts.userId, strUserId));
  },
};

export const passwordResetRepository = {
  async create(db: DbExecutor, strUserId: string, strTokenHash: string, dtExpiresAt: Date) {
    await db.insert(passwordResetTokens).values({ userId: strUserId, tokenHash: strTokenHash, expiresAt: dtExpiresAt });
  },
  async findValid(db: DbExecutor, strTokenHash: string, dtNow: Date) {
    const [row] = await db
      .select()
      .from(passwordResetTokens)
      .where(
        and(
          eq(passwordResetTokens.tokenHash, strTokenHash),
          isNull(passwordResetTokens.usedAt),
          gt(passwordResetTokens.expiresAt, dtNow),
        ),
      )
      .limit(1);
    return row ?? null;
  },
  async markUsed(db: DbExecutor, strId: string, dtNow: Date) {
    await db.update(passwordResetTokens).set({ usedAt: dtNow }).where(eq(passwordResetTokens.id, strId));
  },
};

export const coachProfileRepository = {
  async findByUser(db: DbExecutor, strUserId: string) {
    const [row] = await db.select().from(coachProfiles).where(eq(coachProfiles.userId, strUserId)).limit(1);
    return row ?? null;
  },
};
