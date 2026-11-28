import type { Metadata } from 'next';
import { DateTime } from 'luxon';
import { requireActor } from '@/lib/auth';
import { getDictionary } from '@/lib/i18n';
import { getPageContext, resolveLocaleParam } from '@/lib/page-context';
import { groupByLocalDay } from '@/lib/time';
import { getServices } from '@/services/container';
import { AddSlotsForm, SlotRowActions } from '@/components/coach/availability-forms';
import { LocalTime } from '@/components/ui/local-time';
import { Badge, EmptyState, PageHeader, Panel } from '@/components/ui/primitives';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  return { title: getDictionary(await resolveLocaleParam(params)).coach.availabilityTitle };
}

/** Gestión de slots (DASHC-05) y bloqueo manual (AG-07). */
export default async function CoachAvailabilityPage({ params }: { params: Promise<{ locale: string }> }) {
  const { eLocale, t, strTimezone, strIntl } = await getPageContext(params);
  const objActor = await requireActor(eLocale, 'COACH_ADMIN');
  const services = await getServices();
  const dtNow = new Date();
  const arrSlots = await services.availability.listForCoach(objActor, { dtFromUtc: dtNow, dtToUtc: new Date(dtNow.getTime() + 35 * 86_400_000) });
  const mapDays = groupByLocalDay(arrSlots, (s) => s.startUtc, strTimezone);
  const dtLocalToday = DateTime.now().setZone(strTimezone);

  return (
    <>
      <PageHeader title={t.coach.availabilityTitle} />
      <div className="grid gap-8 xl:grid-cols-[24rem_1fr]">
        <Panel className="h-fit" aria-labelledby="add-title">
          <h2 id="add-title" className="mb-5 text-lg font-semibold">
            {t.coach.addSlots}
          </h2>
          <AddSlotsForm
            eLocale={eLocale}
            t={t}
            strDefaultStart={dtLocalToday.plus({ days: 1 }).toISODate() ?? ''}
            strDefaultEnd={dtLocalToday.plus({ days: 14 }).toISODate() ?? ''}
          />
        </Panel>
        <div className="space-y-6">
          {mapDays.size === 0 ? <EmptyState>{t.booking.noSlots}</EmptyState> : null}
          {[...mapDays.entries()].map(([strDay, arrDaySlots]) => (
            <section key={strDay} aria-label={strDay}>
              <h3 className="mb-2 text-sm font-semibold capitalize text-mist">
                <LocalTime iso={arrDaySlots[0]!.startUtc.toISOString()} locale={strIntl} fallbackTimeZone={strTimezone} options={{ weekday: 'long', day: 'numeric', month: 'long' }} />
              </h3>
              <ul className="divide-y divide-line rounded-xl border border-line bg-surface">
                {arrDaySlots.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
                    <div className="flex items-center gap-3">
                      <span className="tabular font-semibold">
                        <LocalTime iso={s.startUtc.toISOString()} locale={strIntl} fallbackTimeZone={strTimezone} options={{ hour: 'numeric', minute: '2-digit' }} />
                        {' – '}
                        <LocalTime iso={s.endUtc.toISOString()} locale={strIntl} fallbackTimeZone={strTimezone} options={{ hour: 'numeric', minute: '2-digit' }} />
                      </span>
                      {s.status === 'BLOCKED' ? <Badge tone="amber">{t.coach.blocked}{s.blockReason ? `: ${s.blockReason}` : ''}</Badge> : s.bIsBooked ? null : <Badge tone="signal">{t.coach.open}</Badge>}
                    </div>
                    <SlotRowActions eLocale={eLocale} t={t} strSlotId={s.id} bBlocked={s.status === 'BLOCKED'} bBooked={s.bIsBooked} />
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
