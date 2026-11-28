import { Resend } from 'resend';

export interface OutgoingEmail {
  strTo: string;
  strSubject: string;
  strHtml: string;
}

/** Puerto de envío de correo (HC-SRS-NOT-01/02, PAY-05). */
export interface EmailSender {
  readonly strName: string;
  send(objEmail: OutgoingEmail): Promise<void>;
}

export class ResendEmailSender implements EmailSender {
  readonly strName = 'resend';
  private readonly objClient: Resend;

  constructor(
    strApiKey: string,
    private readonly strFrom: string,
  ) {
    this.objClient = new Resend(strApiKey);
  }

  async send(objEmail: OutgoingEmail): Promise<void> {
    const objResult = await this.objClient.emails.send({
      from: this.strFrom,
      to: objEmail.strTo,
      subject: objEmail.strSubject,
      html: objEmail.strHtml,
    });
    if (objResult.error) throw new Error(objResult.error.message);
  }
}

/**
 * Sin proveedor configurado, el correo queda solo en `email_outbox`
 * (visible en /es/dev/mail) y no sale de la máquina.
 */
export class DevOutboxEmailSender implements EmailSender {
  readonly strName = 'dev-outbox';
  async send(): Promise<void> {
    // Intencionalmente vacío: el contenido ya se guardó en email_outbox.
  }
}
