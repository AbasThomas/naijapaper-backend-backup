import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { TermiiService } from './termii.service';
import { TokenBlacklistService } from './token-blacklist.service';
import { OAuthVerifierService } from './oauth-verifier.service';
import { v4 as uuidv4 } from 'uuid';
import { SendOtpDto, VerifyOtpDto, GoogleAuthDto, AppleAuthDto } from './dto/auth.dto';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private config: ConfigService,
    private termii: TermiiService,
    private tokenBlacklist: TokenBlacklistService,
    private oauthVerifier: OAuthVerifierService,
  ) {}

  // ─── OTP ──────────────────────────────────────────────────────────────────

  async sendOtp(dto: SendOtpDto) {
    if (!dto.phone && !dto.email) {
      throw new BadRequestException('Either phone or email is required');
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    
    if (dto.phone) {
      await this.termii.sendOtp(dto.phone, otp);
      this.logger.log(`OTP sent to phone ${dto.phone}`);
    } else if (dto.email) {
      await this.termii.sendEmailOtp(dto.email, otp);
      this.logger.log(`OTP sent to email ${dto.email}`);
    }
    
    return { message: 'OTP sent successfully' };
  }

  async verifyOtp(dto: VerifyOtpDto) {
    if (!dto.phone && !dto.email) {
      throw new BadRequestException('Either phone or email is required');
    }

    const identifier = dto.phone || dto.email!;
    const valid = await this.termii.verifyOtp(identifier, dto.otp);
    if (!valid) throw new UnauthorizedException('Invalid or expired OTP');

    let user = await this.prisma.user.findFirst({
      where: dto.phone ? { phone: dto.phone } : { email: dto.email },
    });

    if (!user) {
      const referralCode = uuidv4().substring(0, 8).toUpperCase();
      user = await this.prisma.user.create({
        data: {
          ...(dto.phone && { phone: dto.phone }),
          ...(dto.email && { email: dto.email }),
          referralCode,
        },
      });
      // Create default free subscription
      await this.prisma.subscription.create({
        data: { userId: user.id, plan: 'FREE', status: 'ACTIVE' },
      });
    }

    return this.generateTokens(user);
  }

  // ─── Google OAuth ─────────────────────────────────────────────────────────

  async googleAuth(dto: GoogleAuthDto) {
    // Verify token using proper OAuth verification
    const tokenInfo = await this.oauthVerifier.verifyGoogleToken(dto.idToken);
    const { email, name, picture } = tokenInfo;

    let user = await this.prisma.user.findFirst({ where: { email } });
    if (!user) {
      const referralCode = uuidv4().substring(0, 8).toUpperCase();
      user = await this.prisma.user.create({
        data: { email, name, avatarUrl: picture, referralCode },
      });
      await this.prisma.subscription.create({
        data: { userId: user.id, plan: 'FREE', status: 'ACTIVE' },
      });
      this.logger.log(`New user created via Google OAuth: ${email}`);
    }
    return this.generateTokens(user);
  }

  // ─── Apple OAuth ──────────────────────────────────────────────────────────

  async appleAuth(dto: AppleAuthDto) {
    // Verify token using proper OAuth verification
    const tokenInfo = await this.oauthVerifier.verifyAppleToken(dto.idToken);
    const email = tokenInfo.email;
    const sub = tokenInfo.sub;

    let user = await this.prisma.user.findFirst({ where: { email } });
    if (!user) {
      const referralCode = uuidv4().substring(0, 8).toUpperCase();
      user = await this.prisma.user.create({
        data: { email, name: dto.fullName, referralCode },
      });
      await this.prisma.subscription.create({
        data: { userId: user.id, plan: 'FREE', status: 'ACTIVE' },
      });
      this.logger.log(`New user created via Apple OAuth: ${email || sub}`);
    }
    return this.generateTokens(user);
  }

  // ─── Token Management ────────────────────────────────────────────────────

  async refresh(refreshToken: string) {
    try {
      const payload = this.jwtService.verify(refreshToken, {
        secret: this.config.get('JWT_REFRESH_SECRET'),
      });

      // Check if all user tokens are blacklisted
      const isBlacklisted = await this.tokenBlacklist.areAllUserTokensBlacklisted(
        payload.sub,
        payload.iat,
      );
      if (isBlacklisted) {
        throw new UnauthorizedException('Token has been revoked');
      }

      const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
      if (!user) throw new UnauthorizedException();
      return this.generateTokens(user);
    } catch (error) {
      if (error instanceof UnauthorizedException) throw error;
      throw new UnauthorizedException('Invalid refresh token');
    }
  }

  async validateUser(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      include: { subscription: true },
    });
  }

  async logout(userId: string, accessToken: string) {
    // Blacklist the current access token
    await this.tokenBlacklist.blacklistToken(accessToken, userId);
    
    // Optionally blacklist all user tokens (uncomment for stricter security)
    // await this.tokenBlacklist.blacklistAllUserTokens(userId);
    
    this.logger.log(`User ${userId} logged out - token blacklisted`);
    return { message: 'Logged out successfully' };
  }

  private generateTokens(user: any) {
    const payload = { sub: user.id, role: user.role };

    const accessToken = this.jwtService.sign(payload, {
      secret: this.config.get('JWT_ACCESS_SECRET'),
      expiresIn: this.config.get('JWT_ACCESS_EXPIRES_IN', '15m'),
    });

    const refreshToken = this.jwtService.sign(payload, {
      secret: this.config.get('JWT_REFRESH_SECRET'),
      expiresIn: this.config.get('JWT_REFRESH_EXPIRES_IN', '30d'),
    });

    return { accessToken, refreshToken, userId: user.id };
  }
}
