import type { Metadata } from 'next';
import Link from 'next/link';
import { formatRank } from '@/domain/rank';
import { requireActor } from '@/lib/auth';
import { getDictionary } from '@/lib/i18n';
import { getPageContext, resolveLocaleParam } from '@/lib/page-context';
import { getServices } from '@/services/container';
import { buttonClasses, EmptyState, PageHeader } from '@/components/ui/primitives';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return { title: getDictionary(await resolveLocaleParam(params)).coach.studentsTitle };
}

/** Búsqueda y listado de alumnos (HC-SRS-DASHC-03). */
export default async function CoachStudentsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ q?: string }> }) {
  const { eLocale, t } = await getPageContext(params);
  const objActor = await requireActor(eLocale, 'COACH_ADMIN');
  const { q: strQuery } = await searchParams;
  const services = await getServices();
  const arrStudents = await services.coach.searchStudents(objActor, strQuery);
  return (
    <>
      <PageHeader title={t.coach.studentsTitle} />
      <form method="get" role="search" className="mb-6 flex max-w-xl gap-2">
        <label htmlFor="q" className="sr-only">
          {t.coach.search}
        </label>
        <input id="q" name="q" type="search" defaultValue={strQuery ?? ''} placeholder={t.coach.search} className="field" />
        <button type="submit" className={buttonClasses('secondary')}>
          {t.coach.searchButton}
        </button>
      </form>
      {arrStudents.length === 0 ? (
        <EmptyState>{t.coach.noStudents}</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-[var(--radius-panel)] border border-line">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead className="bg-raised text-xs text-mist">
              <tr>
                <th scope="col" className="px-4 py-3 font-semibold">{t.coach.student}</th>
                <th scope="col" className="px-4 py-3 font-semibold">Riot ID</th>
                <th scope="col" className="px-4 py-3 font-semibold">{t.student.currentRank}</th>
                <th scope="col" className="px-4 py-3 font-semibold">{t.student.targetRank}</th>
                <th scope="col" className="px-4 py-3 font-semibold">{t.student.mainRole}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line bg-surface">
              {arrStudents.map(({ user, profile, riot }) => (
                <tr key={user.id} className="hover:bg-raised">
                  <td className="px-4 py-3">
                    <Link href={`/${eLocale}/coach-admin/students/${user.id}`} className="font-semibold text-bone underline-offset-4 hover:text-hex hover:underline">
                      {user.displayName}
                    </Link>
                    <span className="block text-xs text-mist">{user.email}</span>
                  </td>
                  <td className="px-4 py-3">{riot ? `${riot.gameName}#${riot.tagLine}` : '—'}</td>
                  <td className="px-4 py-3">{formatRank(profile?.currentTier, profile?.currentDivision, profile?.currentLp, t.tiers)}</td>
                  <td className="px-4 py-3">{formatRank(profile?.targetTier, profile?.targetDivision, null, t.tiers)}</td>
                  <td className="px-4 py-3">{profile?.mainRole ? t.roles[profile.mainRole] : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
