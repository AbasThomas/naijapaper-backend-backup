import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { TokenBlacklistService } from './token-blacklist.service';
import { Request } from 'express';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private config: ConfigService,
    private authService: AuthService,
    private tokenBlacklist: TokenBlacklistService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get('JWT_ACCESS_SECRET'),
      passReqToCallback: true, // Pass request to validate method
    });
  }

  async validate(req: Request, payload: { sub: string; role: string; iat: number }) {
    // Extract token from request
    const token = ExtractJwt.fromAuthHeaderAsBearerToken()(req);
    
    // Check if token is blacklisted
    if (token) {
      const isBlacklisted = await this.tokenBlacklist.isBlacklisted(token);
      if (isBlacklisted) {
        throw new UnauthorizedException('Token has been revoked');
      }

      // Check if all user tokens are blacklisted
      const areAllBlacklisted = await this.tokenBlacklist.areAllUserTokensBlacklisted(
        payload.sub,
        payload.iat,
      );
      if (areAllBlacklisted) {
        throw new UnauthorizedException('All user tokens have been revoked');
      }
    }

    // Validate user exists
    const user = await this.authService.validateUser(payload.sub);
    if (!user) throw new UnauthorizedException('User not found');
    
    return user;
  }
}

