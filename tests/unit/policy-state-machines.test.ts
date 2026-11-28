import { describe, expect, it } from 'vitest';
import { InvalidStateTransitionError } from '@/domain/errors';
import { CANCELLATION_POLICY, computeHoldExpiry, computeRefundAmount, hoursUntil, isWithinStudentChangeWindow } from '@/domain/policy';
import { formatRank, rankToScore } from '@/domain/rank';
import { canTransitionBooking, canTransitionPayment, transitionBooking, transitionPayment } from '@/domain/state-machines';

describe('Regla de 24 horas (HC-SRS-AG-03 / AG-04)', () => {
  const dtStart = new Date('2026-12-10T20:00:00Z');

  it('permite cancelar con exactamente 24:00:00 de antelación', () => {
    expect(isWithinStudentChangeWindow(dtStart, new Date('2026-12-09T20:00:00Z'))).toBe(true);
  });

  it('rechaza con 23:59:59 de antelación', () => {
    expect(isWithinStudentChangeWindow(dtStart, new Date('2026-12-09T20:00:01Z'))).toBe(false);
  });

  it('rechaza si la sesión ya pasó', () => {
    expect(isWithinStudentChangeWindow(dtStart, new Date('2026-12-11T00:00:00Z'))).toBe(false);
    expect(hoursUntil(dtStart, new Date('2026-12-11T00:00:00Z'))).toBeLessThan(0);
  });

  it('el reembolso es del 100 % tanto para alumno (en ventana) como para coach', () => {
    expect(computeRefundAmount(4000, 'STUDENT')).toBe(4000);
    expect(computeRefundAmount(13000, 'COACH')).toBe(13000);
  });

  it('retiene el horario 15 minutos mientras se paga', () => {
    const dtNow = new Date('2026-12-01T12:00:00Z');
    expect(computeHoldExpiry(dtNow).getTime() - dtNow.getTime()).toBe(CANCELLATION_POLICY.nPaymentHoldMinutes * 60_000);
  });
});

describe('Máquina de estados de Booking', () => {
  it('recorre el flujo feliz y el de cancelación con reembolso', () => {
    expect(transitionBooking('PENDING_PAYMENT', 'PAYMENT_SUCCEEDED')).toBe('CONFIRMED');
    expect(transitionBooking('CONFIRMED', 'RESCHEDULE')).toBe('CONFIRMED');
    expect(transitionBooking('CONFIRMED', 'MARK_COMPLETED')).toBe('COMPLETED');
    expect(transitionBooking('CONFIRMED', 'STUDENT_CANCEL')).toBe('CANCELLED');
    expect(transitionBooking('CANCELLED', 'REFUND_SUCCEEDED')).toBe('REFUNDED');
    expect(transitionBooking('PENDING_PAYMENT', 'HOLD_EXPIRED')).toBe('EXPIRED');
  });

  it.each([
    ['PENDING_PAYMENT', 'MARK_COMPLETED'],
    ['COMPLETED', 'STUDENT_CANCEL'],
    ['REFUNDED', 'REFUND_SUCCEEDED'],
    ['EXPIRED', 'PAYMENT_SUCCEEDED'],
    ['CONFIRMED', 'REFUND_SUCCEEDED'],
  ] as const)('rechaza %s + %s', (eFrom, eEvent) => {
    expect(canTransitionBooking(eFrom, eEvent)).toBe(false);
    expect(() => transitionBooking(eFrom, eEvent)).toThrow(InvalidStateTransitionError);
  });
});

describe('Máquina de estados de Payment', () => {
  it('permite pago, reembolso y reintento tras reembolso fallido', () => {
    expect(transitionPayment('CREATED', 'CHECKOUT_STARTED')).toBe('PENDING');
    expect(transitionPayment('PENDING', 'SUCCEEDED')).toBe('SUCCEEDED');
    expect(transitionPayment('SUCCEEDED', 'REFUND_REQUESTED')).toBe('REFUND_PENDING');
    expect(transitionPayment('REFUND_PENDING', 'REFUND_FAILED')).toBe('REFUND_FAILED');
    expect(transitionPayment('REFUND_FAILED', 'REFUND_REQUESTED')).toBe('REFUND_PENDING');
    expect(transitionPayment('REFUND_PENDING', 'REFUND_SUCCEEDED')).toBe('REFUNDED');
  });

  it('no permite reembolsar un pago no cobrado ni cobrar dos veces', () => {
    expect(canTransitionPayment('PENDING', 'REFUND_REQUESTED')).toBe(false);
    expect(canTransitionPayment('SUCCEEDED', 'SUCCEEDED')).toBe(false);
    expect(canTransitionPayment('REFUNDED', 'REFUND_REQUESTED')).toBe(false);
  });
});

describe('Escala de rango para gráficas de progreso (DASHC-04)', () => {
  it('es monótona entre divisiones y tiers', () => {
    const nGold4 = rankToScore({ eTier: 'GOLD', eDivision: 'IV', nLp: 0 });
    const nGold1 = rankToScore({ eTier: 'GOLD', eDivision: 'I', nLp: 99 });
    const nPlat4 = rankToScore({ eTier: 'PLATINUM', eDivision: 'IV', nLp: 0 });
    expect(nGold4).toBeLessThan(nGold1);
    expect(nGold1).toBeLessThan(nPlat4);
    expect(rankToScore({ eTier: 'CHALLENGER', eDivision: null, nLp: 1200 })).toBeGreaterThan(rankToScore({ eTier: 'MASTER', eDivision: null, nLp: 50 }));
  });

  it('formatea con nombres localizados y omite división en ápice', () => {
    expect(formatRank('GOLD', 'II', 40, { GOLD: 'Oro' } as never)).toBe('Oro II, 40 LP');
    expect(formatRank('MASTER', 'I', null)).toBe('Master');
  });
});
