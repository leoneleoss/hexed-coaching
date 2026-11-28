import type { Division, LaneRole, Tier } from '@/domain/enums';
import { APEX_TIERS } from '@/domain/enums';
import { ConflictError, NotFoundError, ValidationError } from '@/domain/errors';
import { riotCacheRepository } from '@/repositories/misc-repository';
import { riotAccountRepository, userRepository } from '@/repositories/user-repository';
import { isSafeHttpUrl, sanitizeOptional, sanitizeText } from '@/lib/sanitize';
import { safeTimeZone } from '@/lib/time';
import type { RiotStatsService } from './riot-stats-service';
import { assertAuthenticated, type Actor, type ServiceDeps } from './types';

/** Perfil del alumno y vinculación de cuenta Riot (HC-SRS-PR-01/02/05, ATH-03/04). */
export function createProfileService(deps: ServiceDeps, riotStats: RiotStatsService) {
  return {
    async getOwnProfile(objActor: Actor | null) {
      assertAuthenticated(objActor);
      const objUser = await userRepository.findById(deps.db, objActor.strUserId);
      if (!objUser) throw new NotFoundError('Usuario', objActor.strUserId);
      const [objProfile, objRiot] = await Promise.all([
        userRepository.getStudentProfile(deps.db, objUser.id),
        riotAccountRepository.findByUser(deps.db, objUser.id),
      ]);
      return { objUser, objProfile, objRiot };
    },

    /** PR-02: nombre, avatar, bio (+ zona horaria e idioma preferidos). */
    async updatePersonalInfo(
      objActor: Actor | null,
      dto: { strDisplayName: string; strAvatarUrl: string | null; strBio: string | null; strTimezone: string; strLocale: string },
    ) {
      assertAuthenticated(objActor);
      if (dto.strAvatarUrl && !isSafeHttpUrl(dto.strAvatarUrl)) throw new ValidationError('La URL del avatar no es válida.');
      return userRepository.updateProfile(deps.db, objActor.strUserId, {
        strDisplayName: sanitizeText(dto.strDisplayName, 60),
        strAvatarUrl: dto.strAvatarUrl,
        strBio: sanitizeOptional(dto.strBio, 280),
        strTimezone: safeTimeZone(dto.strTimezone, 'America/Mexico_City'),
        strLocale: dto.strLocale,
      });
    },

    /** PR-05: meta de rango objetivo y rol principal. */
    async updateGoals(objActor: Actor | null, dto: { eTargetTier: Tier | null; eTargetDivision: Division | null; eMainRole: LaneRole | null }) {
      assertAuthenticated(objActor);
      const eDivision = dto.eTargetTier && APEX_TIERS.includes(dto.eTargetTier) ? null : dto.eTargetDivision;
      return userRepository.upsertStudentProfile(deps.db, objActor.strUserId, {
        eTargetTier: dto.eTargetTier,
        eTargetDivision: eDivision,
        eMainRole: dto.eMainRole,
      });
    },

    /** ATH-03 (alternativa sin RSO): vincula por Riot ID verificando que exista y obteniendo su PUUID. */
    async linkRiotById(objActor: Actor | null, dto: { strGameName: string; strTagLine: string }) {
      assertAuthenticated(objActor);
      const objAccount = await riotStats.resolveRiotId(dto.strGameName, dto.strTagLine);
      return this.saveRiotLink(objActor, { ...objAccount, eLinkedVia: 'RIOT_ID' });
    },

    async saveRiotLink(
      objActor: Actor,
      dto: { strPuuid: string; strGameName: string; strTagLine: string; eLinkedVia: 'RSO' | 'RIOT_ID' },
    ) {
      const objExisting = await riotAccountRepository.findByPuuid(deps.db, dto.strPuuid);
      if (objExisting && objExisting.userId !== objActor.strUserId) {
        throw new ConflictError('Esa cuenta de Riot ya está vinculada a otro usuario.');
      }
      const objRow = await riotAccountRepository.upsert(deps.db, {
        strUserId: objActor.strUserId,
        strPuuid: dto.strPuuid,
        strGameName: dto.strGameName,
        strTagLine: dto.strTagLine,
        strPlatform: deps.strRiotPlatform,
        strRegion: deps.strRiotRegion,
        eLinkedVia: dto.eLinkedVia,
      });
      // Primera sincronización de rango; si Riot falla, la vinculación igual queda hecha.
      try {
        await riotStats.getStudentStats(objActor.strUserId, true);
      } catch {
        /* degradación elegante: se reintenta desde el perfil */
      }
      return objRow;
    },

    /** ATH-04: desvincular. Limpia datos cacheados de esa cuenta. */
    async unlinkRiot(objActor: Actor | null) {
      assertAuthenticated(objActor);
      const objRiot = await riotAccountRepository.findByUser(deps.db, objActor.strUserId);
      if (!objRiot) return;
      await deps.db.transaction(async (tx) => {
        await riotAccountRepository.deleteByUser(tx, objActor.strUserId);
        await userRepository.upsertStudentProfile(tx, objActor.strUserId, {
          eCurrentTier: null,
          eCurrentDivision: null,
          nCurrentLp: null,
        });
        await riotCacheRepository.deleteByPrefix(tx, `ranked:${objRiot.platform}:${objRiot.puuid}`);
        await riotCacheRepository.deleteByPrefix(tx, `matches:${objRiot.region}:${objRiot.puuid}`);
      });
    },
  };
}

export type ProfileService = ReturnType<typeof createProfileService>;
