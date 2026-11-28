/**
 * Política de cancelación / reprogramación / reembolso (HC-SRS-AG-03, AG-04, PAY-07).
 * El SRS deja la política de reembolso "por definir"; se adopta esta regla y queda
 * centralizada aquí para poder ajustarla sin tocar los casos de uso.
 */
export const CANCELLATION_POLICY = {
  /** Antelación mínima (horas) para que el alumno cancele o reprograme. */
  nMinHoursBeforeStart: 24,
  /** Porcentaje reembolsable si el alumno cancela dentro de la ventana permitida. */
  nStudentRefundPercent: 100,
  /** Porcentaje reembolsable cuando cancela el coach. */
  nCoachRefundPercent: 100,
  /** Minutos que se retiene un horario mientras el alumno paga. */
  nPaymentHoldMinutes: 15,
} as const;

const MS_PER_HOUR = 60 * 60 * 1000;

export function hoursUntil(dtStartUtc: Date, dtNowUtc: Date): number {
  return (dtStartUtc.getTime() - dtNowUtc.getTime()) / MS_PER_HOUR;
}

/** true si faltan al menos 24 h exactas (el borde de 24:00:00 está permitido). */
export function isWithinStudentChangeWindow(dtStartUtc: Date, dtNowUtc: Date): boolean {
  return dtStartUtc.getTime() - dtNowUtc.getTime() >= CANCELLATION_POLICY.nMinHoursBeforeStart * MS_PER_HOUR;
}

export type CancelActor = 'STUDENT' | 'COACH';

export function computeRefundAmount(curPaidAmount: number, eActor: CancelActor): number {
  const nPercent =
    eActor === 'COACH' ? CANCELLATION_POLICY.nCoachRefundPercent : CANCELLATION_POLICY.nStudentRefundPercent;
  return Math.round((curPaidAmount * nPercent) / 100);
}

export function computeHoldExpiry(dtNowUtc: Date): Date {
  return new Date(dtNowUtc.getTime() + CANCELLATION_POLICY.nPaymentHoldMinutes * 60 * 1000);
}
