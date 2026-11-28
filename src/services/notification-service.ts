import type { EmailTemplate, Locale } from '@/domain/enums';
import { emailOutboxRepository } from '@/repositories/misc-repository';
import { formatMoney } from '@/lib/money';
import { escapeHtml } from '@/lib/sanitize';
import { formatLocal } from '@/lib/time';
import type { ServiceDeps } from './types';

/**
 * Servicio desacoplado de notificaciones (HC-SRS-NOT-01/02, PAY-05).
 * Cada correo se guarda en `email_outbox` (auditable) y luego se envía por el EmailSender.
 * Un fallo de envío nunca revierte la operación de negocio que lo originó.
 */
export interface EmailContext {
  strTo: string;
  eLocale: Locale;
  strTimezone: string;
}

interface Rendered {
  strSubject: string;
  strBody: string;
}

function layout(strTitle: string, strBody: string, strAppUrl: string): string {
  return `<!doctype html><html><body style="margin:0;background:#120e18;font-family:Arial,sans-serif;color:#eee8dc">
  <table width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
  <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#1b1624;border:1px solid #3a3048;border-radius:12px">
  <tr><td style="padding:28px 32px">
  <p style="margin:0 0 4px;color:#b48cff;font-weight:bold;letter-spacing:.5px">Hexed Coaching</p>
  <h1 style="margin:0 0 16px;font-size:22px;color:#eee8dc">${escapeHtml(strTitle)}</h1>
  <div style="font-size:15px;line-height:1.6;color:#d6cfe0">${strBody}</div>
  <p style="margin:24px 0 0"><a href="${escapeHtml(strAppUrl)}" style="color:#b48cff">${escapeHtml(strAppUrl.replace(/^https?:\/\//, ''))}</a></p>
  </td></tr></table></td></tr></table></body></html>`;
}

export function createNotificationService(deps: ServiceDeps) {
  async function dispatch(objCtx: EmailContext, eTemplate: EmailTemplate, objRendered: Rendered): Promise<void> {
    try {
      const objRow = await emailOutboxRepository.enqueue(deps.db, {
        strTo: objCtx.strTo,
        eTemplate,
        strSubject: objRendered.strSubject,
        strHtml: layout(objRendered.strSubject, objRendered.strBody, deps.strAppUrl),
      });
      try {
        await deps.email.send({ strTo: objRow.toAddress, strSubject: objRow.subject, strHtml: objRow.html });
        await emailOutboxRepository.markSent(deps.db, objRow.id);
      } catch (err) {
        await emailOutboxRepository.markFailed(deps.db, objRow.id, (err as Error).message);
      }
    } catch (err) {
      console.error('[notifications] no se pudo encolar el correo', eTemplate, (err as Error).message);
    }
  }

  const fnWhen = (dtUtc: Date, objCtx: EmailContext) =>
    formatLocal(dtUtc, objCtx.strTimezone, objCtx.eLocale === 'en' ? 'en-US' : 'es-MX', {
      dateStyle: 'full',
      timeStyle: 'short',
    }) + ` (${objCtx.strTimezone})`;

  return {
    /** NOT-02: aviso al coach de una nueva reserva confirmada. */
    async bookingCreatedForCoach(objCtx: EmailContext, dto: { strStudentName: string; strSessionName: string; dtStartUtc: Date; strBookingId: string }) {
      const bEs = objCtx.eLocale === 'es';
      await dispatch(objCtx, 'BOOKING_CREATED_COACH', {
        strSubject: bEs ? `Nueva sesión reservada: ${dto.strSessionName}` : `New session booked: ${dto.strSessionName}`,
        strBody: bEs
          ? `<p><b>${escapeHtml(dto.strStudentName)}</b> reservó <b>${escapeHtml(dto.strSessionName)}</b>.</p><p>Horario: ${escapeHtml(fnWhen(dto.dtStartUtc, objCtx))}</p><p><a style="color:#b48cff" href="${deps.strAppUrl}/es/coach-admin/sessions/${dto.strBookingId}">Ver sesión</a></p>`
          : `<p><b>${escapeHtml(dto.strStudentName)}</b> booked <b>${escapeHtml(dto.strSessionName)}</b>.</p><p>When: ${escapeHtml(fnWhen(dto.dtStartUtc, objCtx))}</p><p><a style="color:#b48cff" href="${deps.strAppUrl}/en/coach-admin/sessions/${dto.strBookingId}">Open session</a></p>`,
      });
    },

    /** PAY-05: confirmación de pago al alumno, sin importar la pasarela. */
    async paymentConfirmedForStudent(
      objCtx: EmailContext,
      dto: { strSessionName: string; dtStartUtc: Date; curAmount: number; strCurrency: string; strProvider: string; strPaymentId: string; nReceiptNumber: number },
    ) {
      const bEs = objCtx.eLocale === 'es';
      const strAmount = formatMoney(dto.curAmount, dto.strCurrency, objCtx.eLocale);
      const strReceiptUrl = `${deps.strAppUrl}/api/receipts/${dto.strPaymentId}`;
      await dispatch(objCtx, 'PAYMENT_CONFIRMED_STUDENT', {
        strSubject: bEs ? `Pago confirmado — ${dto.strSessionName}` : `Payment confirmed — ${dto.strSessionName}`,
        strBody: bEs
          ? `<p>Recibimos tu pago de <b>${strAmount}</b> vía ${escapeHtml(dto.strProvider)}.</p><p>Sesión: <b>${escapeHtml(dto.strSessionName)}</b><br>Horario: ${escapeHtml(fnWhen(dto.dtStartUtc, objCtx))}</p><p>Comprobante #${dto.nReceiptNumber}: <a style="color:#b48cff" href="${strReceiptUrl}">descargar PDF</a></p>`
          : `<p>We received your payment of <b>${strAmount}</b> via ${escapeHtml(dto.strProvider)}.</p><p>Session: <b>${escapeHtml(dto.strSessionName)}</b><br>When: ${escapeHtml(fnWhen(dto.dtStartUtc, objCtx))}</p><p>Receipt #${dto.nReceiptNumber}: <a style="color:#b48cff" href="${strReceiptUrl}">download PDF</a></p>`,
      });
    },

    /** NOT-01: el coach registró retroalimentación. */
    async feedbackPostedForStudent(objCtx: EmailContext, dto: { strSessionName: string; strSummary: string; strBookingId: string }) {
      const bEs = objCtx.eLocale === 'es';
      await dispatch(objCtx, 'FEEDBACK_POSTED_STUDENT', {
        strSubject: bEs ? 'Tu coach dejó retroalimentación' : 'Your coach left feedback',
        strBody: bEs
          ? `<p>Ya está disponible la retroalimentación de tu sesión <b>${escapeHtml(dto.strSessionName)}</b>.</p><blockquote style="border-left:3px solid #b48cff;margin:0;padding-left:12px">${escapeHtml(dto.strSummary.slice(0, 400))}</blockquote><p><a style="color:#b48cff" href="${deps.strAppUrl}/es/bookings/${dto.strBookingId}">Leer completa</a></p>`
          : `<p>Feedback for your <b>${escapeHtml(dto.strSessionName)}</b> session is ready.</p><blockquote style="border-left:3px solid #b48cff;margin:0;padding-left:12px">${escapeHtml(dto.strSummary.slice(0, 400))}</blockquote><p><a style="color:#b48cff" href="${deps.strAppUrl}/en/bookings/${dto.strBookingId}">Read it</a></p>`,
      });
    },

    async passwordReset(objCtx: EmailContext, dto: { strResetUrl: string; nMinutesValid: number }) {
      const bEs = objCtx.eLocale === 'es';
      await dispatch(objCtx, 'PASSWORD_RESET', {
        strSubject: bEs ? 'Restablece tu contraseña' : 'Reset your password',
        strBody: bEs
          ? `<p>Usa este enlace para elegir una nueva contraseña. Vence en ${dto.nMinutesValid} minutos y solo funciona una vez.</p><p><a style="color:#b48cff" href="${escapeHtml(dto.strResetUrl)}">Restablecer contraseña</a></p><p>Si no lo pediste, ignora este correo.</p>`
          : `<p>Use this link to choose a new password. It expires in ${dto.nMinutesValid} minutes and works once.</p><p><a style="color:#b48cff" href="${escapeHtml(dto.strResetUrl)}">Reset password</a></p><p>If you didn't ask for this, ignore this email.</p>`,
      });
    },

    async bookingCancelled(objCtx: EmailContext, dto: { strSessionName: string; dtStartUtc: Date; bByCoach: boolean }) {
      const bEs = objCtx.eLocale === 'es';
      await dispatch(objCtx, 'BOOKING_CANCELLED', {
        strSubject: bEs ? `Sesión cancelada — ${dto.strSessionName}` : `Session cancelled — ${dto.strSessionName}`,
        strBody: bEs
          ? `<p>La sesión del ${escapeHtml(fnWhen(dto.dtStartUtc, objCtx))} fue cancelada${dto.bByCoach ? ' por el coach' : ''}. El reembolso se procesa por el mismo método de pago.</p>`
          : `<p>The session on ${escapeHtml(fnWhen(dto.dtStartUtc, objCtx))} was cancelled${dto.bByCoach ? ' by the coach' : ''}. The refund goes back to your original payment method.</p>`,
      });
    },

    async bookingRescheduled(objCtx: EmailContext, dto: { strSessionName: string; dtOldStartUtc: Date; dtNewStartUtc: Date }) {
      const bEs = objCtx.eLocale === 'es';
      await dispatch(objCtx, 'BOOKING_RESCHEDULED', {
        strSubject: bEs ? `Sesión reprogramada — ${dto.strSessionName}` : `Session rescheduled — ${dto.strSessionName}`,
        strBody: bEs
          ? `<p>Antes: ${escapeHtml(fnWhen(dto.dtOldStartUtc, objCtx))}<br>Ahora: <b>${escapeHtml(fnWhen(dto.dtNewStartUtc, objCtx))}</b></p>`
          : `<p>Before: ${escapeHtml(fnWhen(dto.dtOldStartUtc, objCtx))}<br>Now: <b>${escapeHtml(fnWhen(dto.dtNewStartUtc, objCtx))}</b></p>`,
      });
    },

    async refundProcessed(objCtx: EmailContext, dto: { curAmount: number; strCurrency: string; strProvider: string }) {
      const bEs = objCtx.eLocale === 'es';
      const strAmount = formatMoney(dto.curAmount, dto.strCurrency, objCtx.eLocale);
      await dispatch(objCtx, 'REFUND_PROCESSED', {
        strSubject: bEs ? 'Reembolso procesado' : 'Refund processed',
        strBody: bEs
          ? `<p>Procesamos un reembolso de <b>${strAmount}</b> a tu cuenta de ${escapeHtml(dto.strProvider)}. Puede tardar unos días en reflejarse.</p>`
          : `<p>We refunded <b>${strAmount}</b> to your ${escapeHtml(dto.strProvider)} account. It may take a few days to show up.</p>`,
      });
    },
  };
}

export type NotificationService = ReturnType<typeof createNotificationService>;
