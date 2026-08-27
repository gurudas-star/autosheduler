import { Injectable, Logger } from '@nestjs/common';

export type StubEmailPayload = {
  to: string;
  subject: string;
  body: string;
  templateKey: string;
  notificationId: string;
};

/**
 * Phase 5 email provider stub — logs only.
 * Swap for SMTP/Resend later via EMAIL_PROVIDER env.
 */
@Injectable()
export class EmailStubService {
  private readonly logger = new Logger(EmailStubService.name);

  sendStub(payload: StubEmailPayload) {
    const provider = process.env.EMAIL_PROVIDER ?? 'stub';
    this.logger.log(
      `[email:${provider}] to=${payload.to} template=${payload.templateKey} notificationId=${payload.notificationId}`,
    );
    this.logger.log(`[email:${provider}] subject=${payload.subject}`);
    this.logger.log(`[email:${provider}] body=${payload.body}`);
    return {
      ok: true,
      provider,
      to: payload.to,
      notificationId: payload.notificationId,
    };
  }
}
