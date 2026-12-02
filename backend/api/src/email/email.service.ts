import { Injectable, Logger } from '@nestjs/common';
import { AppConfig } from '../config/app-config';
import type { Email } from './email-templates';

/**
 * Sends email through Resend's HTTP API.
 *
 * Sending never holds up or fails the request that caused it: a reset that
 * cannot be mailed is logged, not shown (the answer to "forgot password" is
 * the same whether an account exists or not). Without RESEND_API_KEY nothing
 * is sent; in development the message is logged instead, links included.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger('Email');
  private warned = false;

  constructor(private readonly config: AppConfig) {}

  /** Whether email can go out at all. */
  get enabled(): boolean {
    return !!this.config.email.apiKey && !!this.config.email.from;
  }

  async send(to: string, email: Email): Promise<boolean> {
    const { apiKey, apiUrl, from } = this.config.email;
    if (!apiKey || !from) {
      if (!this.config.isProduction) {
        this.logger.log(
          `(not sent: no RESEND_API_KEY) To ${to}: ${email.subject}\n${email.text}`,
        );
      } else if (!this.warned) {
        this.warned = true;
        this.logger.warn(
          'RESEND_API_KEY or EMAIL_FROM is not set: password resets, address checks and invitations are not emailed.',
        );
      }
      return false;
    }
    try {
      const response = await fetch(`${apiUrl}/emails`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [to],
          subject: email.subject,
          html: email.html,
          text: email.text,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) {
        // (The status and Resend's own words; never the key or the address.)
        const said = await response.text().catch(() => '');
        this.logger.error(
          `Resend refused an email (${response.status}): ${said.slice(0, 300)}`,
        );
        return false;
      }
      return true;
    } catch (error) {
      this.logger.error(`Could not reach Resend: ${(error as Error).message}`);
      return false;
    }
  }
}
