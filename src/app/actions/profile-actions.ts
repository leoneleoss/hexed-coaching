'use server';

import { revalidatePath } from 'next/cache';
import type { ActionState } from '@/components/ui/form';
import { getCurrentActor, startSession } from '@/lib/auth';
import { getDictionary, resolveLocale } from '@/lib/i18n';
import { describeError } from '@/lib/page-context';
import { fieldErrors, GoalsSchema, ProfileSchema, RiotIdSchema } from '@/lib/validation';
import { getServices } from '@/services/container';

export async function updateProfileAction(_prev: ActionState, objForm: FormData): Promise<ActionState> {
  const eLocale = resolveLocale(String(objForm.get('eLocale')));
  const t = getDictionary(eLocale);
  const objParsed = ProfileSchema.safeParse({
    strDisplayName: objForm.get('strDisplayName'),
    strAvatarUrl: objForm.get('strAvatarUrl'),
    strBio: objForm.get('strBio'),
    strTimezone: objForm.get('strTimezone'),
    strLocale: objForm.get('strLocale'),
  });
  if (!objParsed.success) return { ok: false, errors: fieldErrors(objParsed.error), message: t.errors.VALIDATION };
  try {
    const objActor = await getCurrentActor();
    const services = await getServices();
    const objUser = await services.profile.updatePersonalInfo(objActor, objParsed.data);
    if (objActor && objUser) await startSession({ strUserId: objActor.strUserId, eRole: objActor.eRole, strName: objUser.displayName });
  } catch (err) {
    return { ok: false, message: describeError(t, err) };
  }
  revalidatePath(`/${eLocale}`, 'layout');
  return { ok: true, message: t.common.saved };
}

export async function updateGoalsAction(_prev: ActionState, objForm: FormData): Promise<ActionState> {
  const eLocale = resolveLocale(String(objForm.get('eLocale')));
  const t = getDictionary(eLocale);
  const objParsed = GoalsSchema.safeParse({
    eTargetTier: objForm.get('eTargetTier'),
    eTargetDivision: objForm.get('eTargetDivision'),
    eMainRole: objForm.get('eMainRole'),
  });
  if (!objParsed.success) return { ok: false, errors: fieldErrors(objParsed.error), message: t.errors.VALIDATION };
  try {
    const services = await getServices();
    await services.profile.updateGoals(await getCurrentActor(), objParsed.data);
  } catch (err) {
    return { ok: false, message: describeError(t, err) };
  }
  revalidatePath(`/${eLocale}/profile`);
  revalidatePath(`/${eLocale}/dashboard`);
  return { ok: true, message: t.common.saved };
}

export async function linkRiotAction(_prev: ActionState, objForm: FormData): Promise<ActionState> {
  const eLocale = resolveLocale(String(objForm.get('eLocale')));
  const t = getDictionary(eLocale);
  const objParsed = RiotIdSchema.safeParse({ strGameName: objForm.get('strGameName'), strTagLine: objForm.get('strTagLine') });
  if (!objParsed.success) return { ok: false, errors: fieldErrors(objParsed.error), message: t.errors.VALIDATION };
  try {
    const services = await getServices();
    await services.profile.linkRiotById(await getCurrentActor(), objParsed.data);
  } catch (err) {
    return { ok: false, message: describeError(t, err) };
  }
  revalidatePath(`/${eLocale}/profile`);
  revalidatePath(`/${eLocale}/dashboard`);
  return { ok: true, message: t.profile.linked };
}

export async function unlinkRiotAction(_prev: ActionState, objForm: FormData): Promise<ActionState> {
  const eLocale = resolveLocale(String(objForm.get('eLocale')));
  const t = getDictionary(eLocale);
  try {
    const services = await getServices();
    await services.profile.unlinkRiot(await getCurrentActor());
  } catch (err) {
    return { ok: false, message: describeError(t, err) };
  }
  revalidatePath(`/${eLocale}/profile`);
  revalidatePath(`/${eLocale}/dashboard`);
  return { ok: true, message: t.profile.unlinked };
}

/** Botón "Reintentar" ante caída de la Riot API (HC-SRS-TRUST-01): fuerza refresco ignorando caché. */
export async function refreshRiotStatsAction(objForm: FormData): Promise<void> {
  const eLocale = resolveLocale(String(objForm.get('eLocale')));
  const strStudentId = String(objForm.get('strStudentId') ?? '');
  const objActor = await getCurrentActor();
  if (!objActor) return;
  const strTarget = objActor.eRole === 'COACH_ADMIN' && strStudentId ? strStudentId : objActor.strUserId;
  try {
    const services = await getServices();
    await services.riotStats.getStudentStats(strTarget, true);
  } catch {
    // La página volverá a mostrar el estado de error con opción de reintento.
  }
  revalidatePath(`/${eLocale}/dashboard`);
  revalidatePath(`/${eLocale}/coach-admin/students/${strTarget}`);
}
