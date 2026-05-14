import { Injectable, UnauthorizedException, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import { JwtService } from '@nestjs/jwt';

interface GoogleTokenInfo {
  sub: string;
  email: string;
  email_verified: boolean;
  name?: string;
  picture?: string;
  aud: string;
}

interface AppleTokenPayload {
  iss: string;
  sub: string;
  aud: string;
  exp: number;
  iat: number;
  email?: string;
  email_verified?: boolean;
}

@Injectable()
export class OAuthVerifierService {
  private readonly logger = new Logger(OAuthVerifierService.name);

  constructor(
    private config: ConfigService,
    private jwtService: JwtService,
  ) {}

  /**
   * Verify Google ID token using Google's tokeninfo endpoint
   * @param idToken - Google ID token from client
   * @returns Verified user information
   */
  async verifyGoogleToken(idToken: string): Promise<GoogleTokenInfo> {
    try {
      // Use Google's tokeninfo endpoint for verification
      const response = await axios.get<GoogleTokenInfo>(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${idToken}`,
        { timeout: 5000 }
      );

      const tokenInfo = response.data;

      // Verify the token is for our application
      const expectedClientId = this.config.get('GOOGLE_CLIENT_ID');
      if (tokenInfo.aud !== expectedClientId) {
        throw new UnauthorizedException('Token audience mismatch');
      }

      // Verify email is verified
      if (!tokenInfo.email_verified) {
        throw new UnauthorizedException('Email not verified');
      }

      this.logger.log(`Google token verified for user: ${tokenInfo.email}`);
      return tokenInfo;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        this.logger.error(`Google token verification failed: ${error.message}`);
        throw new UnauthorizedException('Invalid Google token');
      }
      throw error;
    }
  }

  /**
   * Verify Apple ID token
   * Note: This is a simplified verification. For production, use apple-signin-auth package
   * which properly verifies the JWT signature against Apple's public keys
   * @param idToken - Apple ID token from client
   * @returns Verified user information
   */
  async verifyAppleToken(idToken: string): Promise<AppleTokenPayload> {
    try {
      // Decode without verification (NOT SECURE - see note above)
      const decoded = this.jwtService.decode(idToken) as AppleTokenPayload;

      if (!decoded || !decoded.sub) {
        throw new UnauthorizedException('Invalid Apple token structure');
      }

      // Verify issuer
      if (decoded.iss !== 'https://appleid.apple.com') {
        throw new UnauthorizedException('Invalid Apple token issuer');
      }

      // Verify audience (your Apple client ID)
      const expectedClientId = this.config.get('APPLE_CLIENT_ID');
      if (decoded.aud !== expectedClientId) {
        throw new UnauthorizedException('Token audience mismatch');
      }

      // Verify expiration
      const now = Math.floor(Date.now() / 1000);
      if (decoded.exp < now) {
        throw new UnauthorizedException('Apple token expired');
      }

      // TODO: Implement proper signature verification using Apple's public keys
      // See: https://developer.apple.com/documentation/sign_in_with_apple/sign_in_with_apple_rest_api/verifying_a_user
      this.logger.warn('Apple token signature verification not implemented - using basic validation only');

      this.logger.log(`Apple token verified for user: ${decoded.sub}`);
      return decoded;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      this.logger.error(`Apple token verification failed: ${error.message}`);
      throw new UnauthorizedException('Invalid Apple token');
    }
  }

  /**
   * Verify Apple token with proper signature verification (recommended for production)
   * Requires: npm install apple-signin-auth
   * 
   * Example implementation:
   * 
   * import appleSignin from 'apple-signin-auth';
   * 
   * async verifyAppleTokenSecure(idToken: string): Promise<AppleTokenPayload> {
   *   try {
   *     const appleIdTokenClaims = await appleSignin.verifyIdToken(idToken, {
   *       audience: this.config.get('APPLE_CLIENT_ID'),
   *       ignoreExpiration: false,
   *     });
   *     return appleIdTokenClaims as AppleTokenPayload;
   *   } catch (error) {
   *     throw new UnauthorizedException('Invalid Apple token');
   *   }
   * }
   */
}
