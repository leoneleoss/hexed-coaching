import { describe, expect, it } from 'vitest';
import { computeBookableSlots, expandSlotTemplate } from '@/services/availability-service';
import { formatLocal, groupByLocalDay, localDayKey, localWallTimeToUtc, safeTimeZone } from '@/lib/time';

/** HC-SRS-AG-01 / AG-06: disponibilidad y conversión de zonas horarias. */
describe('Zonas horarias (UTC en BD, local en UI)', () => {
  it('convierte hora local a UTC respetando el cambio a horario de verano en Nueva York (8-mar-2026)', () => {
    expect(localWallTimeToUtc('2026-03-07T18:00', 'America/New_York').toISOString()).toBe('2026-03-07T23:00:00.000Z'); // EST UTC-5
    expect(localWallTimeToUtc('2026-03-09T18:00', 'America/New_York').toISOString()).toBe('2026-03-09T22:00:00.000Z'); // EDT UTC-4
  });

  it('respeta el fin del horario de verano en Nueva York (1-nov-2026)', () => {
    expect(localWallTimeToUtc('2026-10-31T18:00', 'America/New_York').toISOString()).toBe('2026-10-31T22:00:00.000Z');
    expect(localWallTimeToUtc('2026-11-02T18:00', 'America/New_York').toISOString()).toBe('2026-11-02T23:00:00.000Z');
  });

  it('Ciudad de México no tiene horario de verano (UTC-6 todo el año)', () => {
    expect(localWallTimeToUtc('2026-01-15T17:00', 'America/Mexico_City').toISOString()).toBe('2026-01-15T23:00:00.000Z');
    expect(localWallTimeToUtc('2026-07-15T17:00', 'America/Mexico_City').toISOString()).toBe('2026-07-15T23:00:00.000Z');
  });

  it('el mismo instante cae en días locales distintos según la zona del alumno', () => {
    const dtUtc = new Date('2026-12-02T03:30:00Z');
    expect(localDayKey(dtUtc, 'America/Mexico_City')).toBe('2026-12-01');
    expect(localDayKey(dtUtc, 'Europe/Madrid')).toBe('2026-12-02');
    expect(formatLocal(dtUtc, 'America/Mexico_City', 'es-MX', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })).toBe('21:30');
  });

  it('agrupa por día local en orden cronológico', () => {
    const arr = [new Date('2026-12-02T05:00:00Z'), new Date('2026-12-01T20:00:00Z'), new Date('2026-12-02T18:00:00Z')];
    const mapGroups = groupByLocalDay(arr, (d) => d, 'America/Mexico_City');
    expect([...mapGroups.keys()]).toEqual(['2026-12-01', '2026-12-02']);
    expect(mapGroups.get('2026-12-01')).toHaveLength(2);
  });

  it('usa una zona de respaldo si la recibida no es válida', () => {
    expect(safeTimeZone('Mars/Olympus', 'UTC')).toBe('UTC');
    expect(safeTimeZone('America/Bogota')).toBe('America/Bogota');
  });
});

describe('Plantilla semanal de slots del coach', () => {
  it('genera slots en UTC conservando la hora local a través del cambio de horario', () => {
    const arrSlots = expandSlotTemplate({
      strStartDate: '2026-03-06',
      strEndDate: '2026-03-10',
      arrWeekdays: [1, 2, 3, 4, 5],
      arrTimes: ['18:00'],
      nSlotMinutes: 90,
      strTimezone: 'America/New_York',
    });
    expect(arrSlots.map((s) => s.dtStartUtc.toISOString())).toEqual([
      '2026-03-06T23:00:00.000Z', // viernes, EST
      '2026-03-09T22:00:00.000Z', // lunes, EDT
      '2026-03-10T22:00:00.000Z',
    ]);
    expect(arrSlots[0]!.dtEndUtc.getTime() - arrSlots[0]!.dtStartUtc.getTime()).toBe(90 * 60_000);
  });

  it('rechaza rangos inválidos o demasiado largos', () => {
    const objBase = { arrWeekdays: [1], arrTimes: ['10:00'], nSlotMinutes: 60, strTimezone: 'UTC' };
    expect(() => expandSlotTemplate({ ...objBase, strStartDate: '2026-05-10', strEndDate: '2026-05-01' })).toThrow();
    expect(() => expandSlotTemplate({ ...objBase, strStartDate: '2026-01-01', strEndDate: '2026-12-31' })).toThrow();
  });
});

describe('computeBookableSlots (regla de disponibilidad)', () => {
  const dtNow = new Date('2026-12-01T12:00:00Z');
  const mkSlot = (strId: string, strStart: string, nMinutes = 90, eStatus: 'OPEN' | 'BLOCKED' = 'OPEN') => {
    const startUtc = new Date(strStart);
    return { id: strId, startUtc, endUtc: new Date(startUtc.getTime() + nMinutes * 60_000), status: eStatus };
  };

  it('marca cada slot con su razón', () => {
    const arrSlots = [
      mkSlot('ok', '2026-12-02T18:00:00Z'),
      mkSlot('blocked', '2026-12-02T20:00:00Z', 90, 'BLOCKED'),
      mkSlot('soon', '2026-12-01T13:00:00Z'),
      mkSlot('short', '2026-12-03T18:00:00Z', 45),
      mkSlot('booked', '2026-12-04T18:00:00Z'),
    ];
    const arrBookings = [{ scheduledStartUtc: new Date('2026-12-04T18:30:00Z'), scheduledEndUtc: new Date('2026-12-04T19:30:00Z') }];
    const objByid = Object.fromEntries(computeBookableSlots(arrSlots, arrBookings, 60, dtNow).map((s) => [s.strSlotId, s]));
    expect(objByid.ok!.bIsSlotAvailable).toBe(true);
    expect(objByid.blocked!.eReason).toBe('BLOCKED');
    expect(objByid.soon!.eReason).toBe('TOO_SOON');
    expect(objByid.short!.eReason).toBe('TOO_SHORT');
    expect(objByid.booked!.eReason).toBe('BOOKED');
  });

  it('una sesión de 90 min no cabe si choca con una reserva que empieza a mitad del bloque', () => {
    const arrSlots = [mkSlot('a', '2026-12-05T18:00:00Z', 180)];
    const arrBookings = [{ scheduledStartUtc: new Date('2026-12-05T19:00:00Z'), scheduledEndUtc: new Date('2026-12-05T20:00:00Z') }];
    expect(computeBookableSlots(arrSlots, arrBookings, 90, dtNow)[0]!.eReason).toBe('BOOKED');
    expect(computeBookableSlots(arrSlots, arrBookings, 60, dtNow)[0]!.eReason).toBe('OK');
  });
});
