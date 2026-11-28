import type { SessionKind } from '@/domain/enums';
import { reviewRepository } from '@/repositories/misc-repository';
import { sessionTypeRepository } from '@/repositories/scheduling-repository';
import { userRepository } from '@/repositories/user-repository';
import type { ServiceDeps } from './types';

/** Landing y catálogo (HC-SRS-LAN-01/02, CAT-01/02). */
export function createCatalogService(deps: ServiceDeps) {
  return {
    async listCatalog(dto: { arrKinds?: SessionKind[]; curMinPrice?: number; curMaxPrice?: number } = {}) {
      const [arrSessionTypes, objBounds] = await Promise.all([
        sessionTypeRepository.listActive(deps.db, dto),
        sessionTypeRepository.priceBounds(deps.db),
      ]);
      return { arrSessionTypes, objBounds };
    },

    async getSessionType(strId: string) {
      return sessionTypeRepository.findById(deps.db, strId);
    },

    async getCoachPublicProfile() {
      return userRepository.findCoach(deps.db);
    },

    async listTestimonials(nLimit = 6) {
      const [arrReviews, objStats] = await Promise.all([
        reviewRepository.listApproved(deps.db, nLimit),
        reviewRepository.stats(deps.db),
      ]);
      return { arrReviews, objStats };
    },
  };
}

export type CatalogService = ReturnType<typeof createCatalogService>;
