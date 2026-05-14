import { Injectable, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';

@Injectable()
export class TokenBlacklistService {
  constructor(
    @Inject(CACHE_MANAGER) private cacheManager: Cache,
    private config: ConfigService,
  ) {}

  /**
   * Add a token to the blacklist
   * @param token - JWT access token
   * @param userId - User ID for logging
   */
  async blacklistToken(token: string, userId: string): Promise<void> {
    // Extract expiry from token or use default TTL
    const ttl = this.getTokenTTL();
    const key = `blacklist:${token}`;
    
    await this.cacheManager.set(key, userId, ttl * 1000); // Convert to milliseconds
  }

  /**
   * Check if a token is blacklisted
   * @param token - JWT access token
   * @returns true if blacklisted, false otherwise
   */
  async isBlacklisted(token: string): Promise<boolean> {
    const key = `blacklist:${token}`;
    const value = await this.cacheManager.get(key);
    return value !== null && value !== undefined;
  }

  /**
   * Blacklist all tokens for a user (e.g., on password change)
   * @param userId - User ID
   */
  async blacklistAllUserTokens(userId: string): Promise<void> {
    const key = `blacklist:user:${userId}`;
    const ttl = this.getRefreshTokenTTL();
    
    await this.cacheManager.set(key, Date.now(), ttl * 1000);
  }

  /**
   * Check if all user tokens are blacklisted
   * @param userId - User ID
   * @param tokenIssuedAt - Token issued timestamp
   * @returns true if all tokens blacklisted, false otherwise
   */
  async areAllUserTokensBlacklisted(userId: string, tokenIssuedAt: number): Promise<boolean> {
    const key = `blacklist:user:${userId}`;
    const blacklistTime = await this.cacheManager.get<number>(key);
    
    if (!blacklistTime) return false;
    
    // If token was issued before blacklist time, it's invalid
    return tokenIssuedAt < blacklistTime;
  }

  /**
   * Get access token TTL in seconds
   */
  private getTokenTTL(): number {
    const expiresIn = this.config.get('JWT_ACCESS_EXPIRES_IN', '15m');
    return this.parseDuration(expiresIn);
  }

  /**
   * Get refresh token TTL in seconds
   */
  private getRefreshTokenTTL(): number {
    const expiresIn = this.config.get('JWT_REFRESH_EXPIRES_IN', '30d');
    return this.parseDuration(expiresIn);
  }

  /**
   * Parse duration string (e.g., '15m', '30d') to seconds
   */
  private parseDuration(duration: string): number {
    const match = duration.match(/^(\d+)([smhd])$/);
    if (!match) return 900; // Default 15 minutes

    const value = parseInt(match[1], 10);
    const unit = match[2];

    switch (unit) {
      case 's': return value;
      case 'm': return value * 60;
      case 'h': return value * 3600;
      case 'd': return value * 86400;
      default: return 900;
    }
  }
}
