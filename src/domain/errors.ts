/**
 * Errores de dominio tipados. La capa de presentación los traduce a mensajes
 * localizados mediante `code`; nunca se exponen detalles internos al usuario.
 */
export type DomainErrorCode =
  | 'VALIDATION'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'EMAIL_TAKEN'
  | 'INVALID_CREDENTIALS'
  | 'INVALID_TOKEN'
  | 'RATE_LIMITED'
  | 'SLOT_UNAVAILABLE'
  | 'CANCELLATION_WINDOW_CLOSED'
  | 'INVALID_STATE_TRANSITION'
  | 'PAYMENT_PROVIDER_UNAVAILABLE'
  | 'PAYMENT_FAILED'
  | 'WEBHOOK_SIGNATURE_INVALID'
  | 'REFUND_NOT_ALLOWED'
  | 'RIOT_UNAVAILABLE'
  | 'RIOT_ACCOUNT_NOT_FOUND'
  | 'RIOT_NOT_LINKED';

export class DomainError extends Error {
  readonly code: DomainErrorCode;
  readonly details?: Record<string, unknown>;

  constructor(code: DomainErrorCode, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = new.target.name;
    this.code = code;
    this.details = details;
  }
}

export class ValidationError extends DomainError {
  constructor(message: string, details?: Record<string, unknown>) {
    super('VALIDATION', message, details);
  }
}
export class UnauthenticatedError extends DomainError {
  constructor(message = 'Se requiere iniciar sesión.') {
    super('UNAUTHENTICATED', message);
  }
}
export class ForbiddenError extends DomainError {
  constructor(message = 'No tienes permiso para esta acción.') {
    super('FORBIDDEN', message);
  }
}
export class NotFoundError extends DomainError {
  constructor(strEntity: string, strId?: string) {
    super('NOT_FOUND', `${strEntity} no encontrado.`, strId ? { strId } : undefined);
  }
}
export class ConflictError extends DomainError {
  constructor(message: string, code: DomainErrorCode = 'CONFLICT') {
    super(code, message);
  }
}
export class InvalidStateTransitionError extends DomainError {
  constructor(strMachine: string, strFrom: string, strEvent: string) {
    super('INVALID_STATE_TRANSITION', `Transición inválida en ${strMachine}: ${strFrom} + ${strEvent}`, {
      strMachine,
      strFrom,
      strEvent,
    });
  }
}
export class CancellationWindowClosedError extends DomainError {
  constructor(nHoursRemaining: number) {
    super(
      'CANCELLATION_WINDOW_CLOSED',
      'Solo puedes cancelar o reprogramar con al menos 24 horas de anticipación.',
      { nHoursRemaining },
    );
  }
}
export class SlotUnavailableError extends DomainError {
  constructor() {
    super('SLOT_UNAVAILABLE', 'El horario seleccionado ya no está disponible.');
  }
}
export class RiotUnavailableError extends DomainError {
  constructor(message = 'La Riot Games API no está disponible temporalmente.') {
    super('RIOT_UNAVAILABLE', message);
  }
}
export class PaymentProviderError extends DomainError {
  constructor(strProvider: string, message: string) {
    super('PAYMENT_PROVIDER_UNAVAILABLE', message, { strProvider });
  }
}
export class WebhookSignatureError extends DomainError {
  constructor(strProvider: string) {
    super('WEBHOOK_SIGNATURE_INVALID', `Firma de webhook inválida (${strProvider}).`, { strProvider });
  }
}

export function isDomainError(err: unknown): err is DomainError {
  return err instanceof DomainError;
}
