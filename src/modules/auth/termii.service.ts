import { Injectable, Logger, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';
import axios from 'axios';

@Injectable()
export class TermiiService {
  private readonly logger = new Logger(TermiiService.name);
  private readonly OTP_TTL = 300; // 5 minutes

  constructor(private config: ConfigService) {}

  async sendOtp(phone: string, otp: string): Promise<void> {
    const isDev = this.config.get('NODE_ENV') === 'development';

    if (isDev) {
      // In dev, log OTP instead of sending SMS
      this.logger.warn(`[DEV] OTP for ${phone}: ${otp}`);
      await this.storeOtp(phone, otp);
      return;
    }

    try {
      await axios.post(`${this.config.get('TERMII_BASE_URL')}/sms/send`, {
        to: phone,
        from: this.config.get('TERMII_SENDER_ID'),
        sms: `Your NaijaPaper verification code is: ${otp}. Valid for 5 minutes. Do not share.`,
        type: 'plain',
        channel: 'dnd',
        api_key: this.config.get('TERMII_API_KEY'),
      });
      await this.storeOtp(phone, otp);
    } catch (error) {
      this.logger.error(`Failed to send OTP to ${phone}:`, error.message);
      throw new InternalServerErrorException('Failed to send OTP');
    }
  }

  async sendEmailOtp(email: string, otp: string): Promise<void> {
    const isDev = this.config.get('NODE_ENV') === 'development';

    if (isDev) {
      // In dev, log OTP instead of sending email
      this.logger.warn(`[DEV] Email OTP for ${email}: ${otp}`);
      await this.storeOtp(email, otp);
      return;
    }

    try {
      // Use Termii Email API or fallback to another email service
      // For now, using a simple email service (you can integrate SendGrid, Mailgun, etc.)
      await axios.post(`${this.config.get('TERMII_BASE_URL')}/email/send`, {
        to: email,
        from: this.config.get('TERMII_SENDER_EMAIL', 'noreply@naijapaper.com'),
        subject: 'Your NaijaPaper Verification Code',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2 style="color: #6366F1;">NaijaPaper Verification</h2>
            <p>Your verification code is:</p>
            <h1 style="color: #6366F1; font-size: 32px; letter-spacing: 5px;">${otp}</h1>
            <p>This code will expire in 5 minutes.</p>
            <p style="color: #666; font-size: 12px;">If you didn't request this code, please ignore this email.</p>
          </div>
        `,
        api_key: this.config.get('TERMII_API_KEY'),
      });
      await this.storeOtp(email, otp);
      this.logger.log(`Email OTP sent to ${email}`);
    } catch (error) {
      this.logger.error(`Failed to send email OTP to ${email}:`, error.message);
      // Fallback: Store OTP anyway for dev/testing
      await this.storeOtp(email, otp);
      this.logger.warn(`[FALLBACK] Email OTP stored for ${email}: ${otp}`);
    }
  }

  async verifyOtp(identifier: string, otp: string): Promise<boolean> {
    // In-memory store for dev (use Redis in production)
    const stored = this.otpStore.get(identifier);
    if (!stored) return false;
    if (Date.now() > stored.expiresAt) {
      this.otpStore.delete(identifier);
      return false;
    }
    if (stored.otp !== otp) return false;
    this.otpStore.delete(identifier);
    return true;
  }

  // Simple in-memory OTP store (replace with Redis in production)
  private otpStore = new Map<string, { otp: string; expiresAt: number }>();

  private async storeOtp(identifier: string, otp: string): Promise<void> {
    this.otpStore.set(identifier, {
      otp,
      expiresAt: Date.now() + this.OTP_TTL * 1000,
    });
  }
}
