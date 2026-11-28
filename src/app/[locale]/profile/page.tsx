import type { Metadata } from 'next';
import { requireActor } from '@/lib/auth';
import { getEnv } from '@/lib/env';
import { getDictionary } from '@/lib/i18n';
import { getPageContext, resolveLocaleParam } from '@/lib/page-context';
import { getServices } from '@/services/container';
import { GoalsForm, PersonalInfoForm, RiotLinkForm } from '@/components/profile/profile-forms';
import { Alert, Container, PageHeader, Panel } from '@/components/ui/primitives';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return { title: getDictionary(await resolveLocaleParam(params)).profile.title };
}

function listTimezones(strCurrent: string): string[] {
  const arrAll = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : ['UTC'];
  return arrAll.includes(strCurrent) ? arrAll : [strCurrent, ...arrAll];
}

/** Perfil del alumno (HC-SRS-PR-01/02/05) y vinculación Riot (ATH-03/04). */
export default async function ProfilePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ riot?: string }> }) {
  const { eLocale, t } = await getPageContext(params);
  const objActor = await requireActor(eLocale);
  const { riot: strRiotResult } = await searchParams;
  const services = await getServices();
  const { objUser, objProfile, objRiot } = await services.profile.getOwnProfile(objActor);
  const env = getEnv();

  return (
    <Container className="max-w-4xl py-12">
      <PageHeader title={t.profile.title} />
      {strRiotResult === 'error' ? (
        <Alert tone="ember" className="mb-6">
          {t.errors.RIOT_UNAVAILABLE}
        </Alert>
      ) : null}
      <div className="space-y-6">
        <Panel aria-labelledby="personal-title">
          <h2 id="personal-title" className="mb-5 text-xl font-semibold">
            {t.profile.personal}
          </h2>
          <PersonalInfoForm
            eLocale={eLocale}
            t={t}
            arrTimezones={listTimezones(objUser.timezone)}
            objDefaults={{
              strDisplayName: objUser.displayName,
              strAvatarUrl: objUser.avatarUrl ?? '',
              strBio: objUser.bio ?? '',
              strTimezone: objUser.timezone,
              strLocale: objUser.locale,
            }}
          />
        </Panel>

        {objActor.eRole === 'STUDENT' ? (
          <>
            <Panel aria-labelledby="goals-title">
              <h2 id="goals-title" className="mb-5 text-xl font-semibold">
                {t.profile.goals}
              </h2>
              <GoalsForm
                eLocale={eLocale}
                t={t}
                objDefaults={{
                  eTargetTier: objProfile?.targetTier ?? '',
                  eTargetDivision: objProfile?.targetDivision ?? '',
                  eMainRole: objProfile?.mainRole ?? '',
                }}
              />
            </Panel>
            <Panel id="riot" aria-labelledby="riot-title" className="scroll-mt-24">
              <h2 id="riot-title" className="mb-5 text-xl font-semibold">
                {t.profile.riotTitle}
              </h2>
              <RiotLinkForm
                eLocale={eLocale}
                t={t}
                bRsoEnabled={Boolean(env.RSO_CLIENT_ID && env.RSO_CLIENT_SECRET)}
                objLinked={objRiot ? { strGameName: objRiot.gameName, strTagLine: objRiot.tagLine, strVia: objRiot.linkedVia } : null}
              />
            </Panel>
          </>
        ) : null}
      </div>
    </Container>
  );
}
