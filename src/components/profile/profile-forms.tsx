'use client';

import { useActionState, useState } from 'react';
import { linkRiotAction, unlinkRiotAction, updateGoalsAction, updateProfileAction } from '@/app/actions/profile-actions';
import { APEX_TIERS, DIVISIONS, LANE_ROLES, LOCALES, TIERS, type Locale, type Tier } from '@/domain/enums';
import type { Dictionary } from '@/lib/i18n';
import { Field, FormMessage, INITIAL_ACTION_STATE, SelectInput, SubmitButton, TextArea, TextInput } from '@/components/ui/form';

export function PersonalInfoForm({
  eLocale,
  t,
  objDefaults,
  arrTimezones,
}: {
  eLocale: Locale;
  t: Dictionary;
  objDefaults: { strDisplayName: string; strAvatarUrl: string; strBio: string; strTimezone: string; strLocale: string };
  arrTimezones: string[];
}) {
  const [objState, fnAction] = useActionState(updateProfileAction, INITIAL_ACTION_STATE);
  return (
    <form action={fnAction} className="space-y-5" noValidate>
      <input type="hidden" name="eLocale" value={eLocale} />
      <FormMessage state={objState} />
      <Field id="strDisplayName" label={t.auth.displayName} error={objState.errors?.strDisplayName}>
        <TextInput id="strDisplayName" name="strDisplayName" defaultValue={objDefaults.strDisplayName} maxLength={60} required error={objState.errors?.strDisplayName} />
      </Field>
      <Field id="strAvatarUrl" label={`${t.profile.avatarUrl} (${t.common.optional})`} error={objState.errors?.strAvatarUrl}>
        <TextInput id="strAvatarUrl" name="strAvatarUrl" type="url" inputMode="url" defaultValue={objDefaults.strAvatarUrl} placeholder="https://" error={objState.errors?.strAvatarUrl} />
      </Field>
      <Field id="strBio" label={`${t.profile.bio} (${t.common.optional})`} error={objState.errors?.strBio} hint="280">
        <TextArea id="strBio" name="strBio" defaultValue={objDefaults.strBio} maxLength={280} rows={3} error={objState.errors?.strBio} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="strTimezone" label={t.profile.timezone}>
          <SelectInput id="strTimezone" name="strTimezone" defaultValue={objDefaults.strTimezone}>
            {arrTimezones.map((strTz) => (
              <option key={strTz} value={strTz}>
                {strTz.replace(/_/g, ' ')}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field id="strLocale" label={t.profile.locale}>
          <SelectInput id="strLocale" name="strLocale" defaultValue={objDefaults.strLocale}>
            {LOCALES.map((e) => (
              <option key={e} value={e}>
                {e === 'es' ? 'Español' : 'English'}
              </option>
            ))}
          </SelectInput>
        </Field>
      </div>
      <SubmitButton>{t.common.save}</SubmitButton>
    </form>
  );
}

export function GoalsForm({
  eLocale,
  t,
  objDefaults,
}: {
  eLocale: Locale;
  t: Dictionary;
  objDefaults: { eTargetTier: string; eTargetDivision: string; eMainRole: string };
}) {
  const [objState, fnAction] = useActionState(updateGoalsAction, INITIAL_ACTION_STATE);
  const [strTier, setTier] = useState(objDefaults.eTargetTier);
  const bIsApex = strTier !== '' && APEX_TIERS.includes(strTier as Tier);
  return (
    <form action={fnAction} className="space-y-5" noValidate>
      <input type="hidden" name="eLocale" value={eLocale} />
      <FormMessage state={objState} />
      <div className="grid gap-5 sm:grid-cols-3">
        <Field id="eTargetTier" label={t.profile.targetTier}>
          <SelectInput id="eTargetTier" name="eTargetTier" value={strTier} onChange={(e) => setTier(e.target.value)}>
            <option value="">{t.profile.noneOption}</option>
            {TIERS.map((e) => (
              <option key={e} value={e}>
                {t.tiers[e]}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field id="eTargetDivision" label={t.profile.targetDivision}>
          <SelectInput id="eTargetDivision" name="eTargetDivision" defaultValue={objDefaults.eTargetDivision} disabled={bIsApex}>
            <option value="">{t.profile.noneOption}</option>
            {[...DIVISIONS].reverse().map((e) => (
              <option key={e} value={e}>
                {e}
              </option>
            ))}
          </SelectInput>
        </Field>
        <Field id="eMainRole" label={t.profile.mainRole}>
          <SelectInput id="eMainRole" name="eMainRole" defaultValue={objDefaults.eMainRole}>
            <option value="">{t.profile.noneOption}</option>
            {LANE_ROLES.map((e) => (
              <option key={e} value={e}>
                {t.roles[e]}
              </option>
            ))}
          </SelectInput>
        </Field>
      </div>
      <SubmitButton>{t.common.save}</SubmitButton>
    </form>
  );
}

export function RiotLinkForm({
  eLocale,
  t,
  objLinked,
  bRsoEnabled,
}: {
  eLocale: Locale;
  t: Dictionary;
  objLinked: { strGameName: string; strTagLine: string; strVia: string } | null;
  bRsoEnabled: boolean;
}) {
  const [objLinkState, fnLink] = useActionState(linkRiotAction, INITIAL_ACTION_STATE);
  const [objUnlinkState, fnUnlink] = useActionState(unlinkRiotAction, INITIAL_ACTION_STATE);

  if (objLinked) {
    return (
      <div className="space-y-4">
        <FormMessage state={objLinkState.message ? objLinkState : objUnlinkState} />
        <p>
          {t.profile.riotLinked}{' '}
          <span className="font-semibold">
            {objLinked.strGameName}
            <span className="text-mist">#{objLinked.strTagLine}</span>
          </span>
        </p>
        <p className="text-sm text-mist">
          {t.profile.riotVia}: {objLinked.strVia === 'RSO' ? 'Riot Sign-On' : 'Riot ID'}
        </p>
        <form
          action={fnUnlink}
          onSubmit={(e) => {
            if (!window.confirm(t.profile.unlinkConfirm)) e.preventDefault();
          }}
        >
          <input type="hidden" name="eLocale" value={eLocale} />
          <SubmitButton variant="danger">{t.profile.unlink}</SubmitButton>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <FormMessage state={objLinkState.message ? objLinkState : objUnlinkState} />
      <p className="text-mist">{t.profile.riotNotLinked}</p>
      {bRsoEnabled ? (
        <a href={`/api/auth/riot/start?locale=${eLocale}`} className="inline-flex min-h-11 items-center rounded-[10px] border border-line-strong bg-raised px-5 font-semibold hover:border-hex/70">
          {t.profile.linkRso}
        </a>
      ) : (
        <p className="text-sm text-mist">{t.profile.rsoUnavailable}</p>
      )}
      <form action={fnLink} className="grid gap-4 sm:grid-cols-[1fr_8rem_auto] sm:items-end" noValidate>
        <input type="hidden" name="eLocale" value={eLocale} />
        <Field id="strGameName" label={t.profile.gameName} error={objLinkState.errors?.strGameName}>
          <TextInput id="strGameName" name="strGameName" required maxLength={16} autoComplete="off" error={objLinkState.errors?.strGameName} />
        </Field>
        <Field id="strTagLine" label={t.profile.tagLine} error={objLinkState.errors?.strTagLine}>
          <TextInput id="strTagLine" name="strTagLine" required maxLength={6} placeholder="LAN" autoComplete="off" error={objLinkState.errors?.strTagLine} />
        </Field>
        <SubmitButton variant="secondary">{t.profile.linkById}</SubmitButton>
      </form>
    </div>
  );
}
