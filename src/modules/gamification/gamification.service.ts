import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { Cron } from '@nestjs/schedule';
import Redis from 'ioredis';

// ─── XP Level System (12 tiers) ──────────────────────────────────────────────
export const XP_LEVELS = [
  { level: 1, name: 'Novice Naija', minXp: 0 },
  { level: 2, name: 'Jambite', minXp: 100 },
  { level: 3, name: 'SS1 Scholar', minXp: 300 },
  { level: 4, name: 'SS2 Grinder', minXp: 700 },
  { level: 5, name: 'SS3 Warrior', minXp: 1500 },
  { level: 6, name: 'NECO Champion', minXp: 3000 },
  { level: 7, name: 'WAEC Warrior', minXp: 6000 },
  { level: 8, name: 'JAMB Legend', minXp: 10000 },
  { level: 9, name: 'Post-UTME Pro', minXp: 15000 },
  { level: 10, name: 'Exam Guru', minXp: 25000 },
  { level: 11, name: 'Naija Einstein', minXp: 40000 },
  { level: 12, name: 'WAEC Overlord', minXp: 60000 },
];

const LEADERBOARD_KEYS = {
  national: 'leaderboard:national',
  byState: (state: string) => `leaderboard:state:${state}`,
  byExam: (exam: string) => `leaderboard:exam:${exam}`,
};

@Injectable()
export class GamificationService implements OnModuleInit {
  private readonly logger = new Logger(GamificationService.name);
  private redis: Redis;

  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
  ) {}

  onModuleInit() {
    this.redis = new Redis(this.config.get<string>('REDIS_URL') ?? 'redis://localhost:6379');
  }

  // ─── Level Calculation ────────────────────────────────────────────────────

  getLevelInfo(xp: number) {
    let current = XP_LEVELS[0];
    let next = XP_LEVELS[1];

    for (let i = XP_LEVELS.length - 1; i >= 0; i--) {
      if (xp >= XP_LEVELS[i].minXp) {
        current = XP_LEVELS[i];
        next = XP_LEVELS[i + 1] || null;
        break;
      }
    }

    const xpToNext = next ? next.minXp - xp : 0;
    const progressPct = next
      ? Math.round(((xp - current.minXp) / (next.minXp - current.minXp)) * 100)
      : 100;

    return { ...current, xpToNext, nextLevel: next, progressPct };
  }

  // ─── XP & Leaderboard ────────────────────────────────────────────────────

  async addXp(userId: string, xp: number, examType?: string, state?: string) {
    // Guard against NaN/invalid XP values
    const safeXp = Math.max(0, Math.floor(Number(xp) || 0));
    if (safeXp === 0) return 0;

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { xpTotal: { increment: safeXp } },
      select: { xpTotal: true, state: true, examTarget: true },
    });

    const userState = state || user.state;
    const userExam = examType || user.examTarget;

    await this.redis.zincrby(LEADERBOARD_KEYS.national, safeXp, userId);
    if (userState) await this.redis.zincrby(LEADERBOARD_KEYS.byState(userState), safeXp, userId);
    if (userExam) await this.redis.zincrby(LEADERBOARD_KEYS.byExam(String(userExam)), safeXp, userId);

    await this.checkLevelAchievements(userId, user.xpTotal);
    return user.xpTotal;
  }

  async getLeaderboard(scope: 'national' | 'state' | 'exam', filter?: string, limit = 50) {
    let key = LEADERBOARD_KEYS.national;
    if (scope === 'state' && filter) key = LEADERBOARD_KEYS.byState(filter);
    if (scope === 'exam' && filter) key = LEADERBOARD_KEYS.byExam(filter);

    const entries = await this.redis.zrevrangebyscore(
      key, '+inf', '-inf', 'WITHSCORES', 'LIMIT', 0, limit,
    );

    const leaderboard = [];
    for (let i = 0; i < entries.length; i += 2) {
      const userId = entries[i];
      const xp = parseInt(entries[i + 1]);
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true, avatarUrl: true, examTarget: true, state: true, xpTotal: true },
      });
      if (user) {
        const levelInfo = this.getLevelInfo(xp);
        leaderboard.push({
          rank: leaderboard.length + 1,
          ...user,
          xp,
          level: levelInfo.level,
          levelName: levelInfo.name,
        });
      }
    }

    return leaderboard;
  }

  async getUserRank(userId: string, scope = 'national', filter?: string) {
    let key = LEADERBOARD_KEYS.national;
    if (scope === 'state' && filter) key = LEADERBOARD_KEYS.byState(filter);
    if (scope === 'exam' && filter) key = LEADERBOARD_KEYS.byExam(filter);

    const [rank, xp] = await Promise.all([
      this.redis.zrevrank(key, userId),
      this.redis.zscore(key, userId),
    ]);

    return {
      rank: rank !== null ? rank + 1 : null,
      xp: xp ? parseInt(xp) : 0,
    };
  }

  // ─── Streak Management ────────────────────────────────────────────────────

  async updateStreak(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { lastActiveAt: true, streakCurrent: true, streakLongest: true },
    });

    const now = new Date();
    const todayDate = this.toDateString(now);
    const lastActive = user?.lastActiveAt;
    const lastActiveDate = lastActive ? this.toDateString(lastActive) : null;

    let newStreak = user?.streakCurrent || 0;

    if (!lastActiveDate) {
      // First ever activity
      newStreak = 1;
    } else if (lastActiveDate === todayDate) {
      // Already active today — no change, just update lastActiveAt timestamp
    } else {
      const yesterday = this.toDateString(new Date(now.getTime() - 24 * 60 * 60 * 1000));
      if (lastActiveDate === yesterday) {
        // Active yesterday → continue streak
        newStreak += 1;
      } else {
        // Missed a day → reset streak
        newStreak = 1;
      }
    }

    const newLongest = Math.max(newStreak, user?.streakLongest || 0);

    await this.prisma.user.update({
      where: { id: userId },
      data: { streakCurrent: newStreak, streakLongest: newLongest, lastActiveAt: now },
    });

    // Check streak achievements
    await this.checkStreakAchievements(userId, newStreak);

    return { streakCurrent: newStreak, streakLongest: newLongest };
  }

  /** Returns 'YYYY-MM-DD' in WAT (UTC+1) */
  private toDateString(date: Date): string {
    const wat = new Date(date.getTime() + 60 * 60 * 1000); // UTC+1
    return wat.toISOString().slice(0, 10);
  }

  // ─── Achievements ─────────────────────────────────────────────────────────

  async getAchievements(userId: string) {
    const [all, earned] = await Promise.all([
      this.prisma.achievement.findMany({ orderBy: { xpReward: 'desc' } }),
      this.prisma.userAchievement.findMany({
        where: { userId },
        select: { achievementId: true, earnedAt: true },
      }),
    ]);

    const earnedMap = new Map(earned.map((e) => [e.achievementId, e.earnedAt]));

    return all.map((a) => ({
      ...a,
      earned: earnedMap.has(a.id),
      earnedAt: earnedMap.get(a.id) || null,
    }));
  }

  async getAchievementsProgress(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { xpTotal: true, streakCurrent: true, streakLongest: true },
    });

    const [questionCount, mockCount, communityPosts, referralCount] = await Promise.all([
      this.prisma.examAnswer.count({ where: { session: { userId } } }),
      this.prisma.examSession.count({ where: { userId, status: 'SUBMITTED' } }),
      this.prisma.forumQuestion.count({ where: { authorId: userId } }),
      this.prisma.referral.count({ where: { senderId: userId } }),
    ]);

    const levelInfo = this.getLevelInfo(user?.xpTotal || 0);

    return {
      xpTotal: user?.xpTotal || 0,
      level: levelInfo,
      streakCurrent: user?.streakCurrent || 0,
      streakLongest: user?.streakLongest || 0,
      questionsAnswered: questionCount,
      mocksTaken: mockCount,
      communityPosts,
      referralsMade: referralCount,
      nextMilestones: this.calculateNextMilestones(
        user?.xpTotal || 0, questionCount, mockCount, user?.streakCurrent || 0,
      ),
    };
  }

  private calculateNextMilestones(xp: number, questions: number, mocks: number, streak: number) {
    const xpMilestones = [100, 300, 700, 1500, 3000, 6000, 10000, 25000, 60000];
    const questionMilestones = [10, 50, 100, 500, 1000];
    const mockMilestones = [1, 5, 10, 25, 50];
    const streakMilestones = [3, 7, 14, 30, 60, 100];

    return {
      nextXp: xpMilestones.find((m) => m > xp),
      nextQuestions: questionMilestones.find((m) => m > questions),
      nextMocks: mockMilestones.find((m) => m > mocks),
      nextStreak: streakMilestones.find((m) => m > streak),
    };
  }

  async unlockAchievement(userId: string, achievementKey: string) {
    const achievement = await this.prisma.achievement.findUnique({ where: { key: achievementKey } });
    if (!achievement) return;

    const existing = await this.prisma.userAchievement.findUnique({
      where: { userId_achievementId: { userId, achievementId: achievement.id } },
    });
    if (existing) return; // Already earned

    await this.prisma.userAchievement.create({
      data: { userId, achievementId: achievement.id },
    });

    if (achievement.xpReward > 0) {
      await this.addXp(userId, achievement.xpReward);
    }

    this.logger.log(`Achievement unlocked: ${achievementKey} for user ${userId}`);
    return achievement;
  }

  private async checkStreakAchievements(userId: string, streak: number) {
    const streakAchievements: Record<number, string> = {
      3: 'streak_3',
      7: 'streak_7',
      14: 'streak_14',
      30: 'streak_30',
      60: 'streak_60',
      100: 'streak_100',
    };
    const key = streakAchievements[streak];
    if (key) await this.unlockAchievement(userId, key);
  }

  private async checkLevelAchievements(userId: string, xp: number) {
    const levelInfo = this.getLevelInfo(xp);
    if (levelInfo.level >= 12) {
      await this.unlockAchievement(userId, 'level_max');
    }
  }

  async checkMockAchievements(userId: string) {
    const mockCount = await this.prisma.examSession.count({
      where: { userId, status: 'SUBMITTED' },
    });
    const mockAchievements: Record<number, string> = {
      1: 'first_mock',
      5: 'mock_5',
      10: 'mock_10',
      25: 'mock_25',
      50: 'mock_50',
    };
    const key = mockAchievements[mockCount];
    if (key) await this.unlockAchievement(userId, key);
  }

  async checkScoreAchievements(userId: string, score: number) {
    if (score >= 100) await this.unlockAchievement(userId, 'score_100');
    else if (score >= 90) await this.unlockAchievement(userId, 'score_90');
    else if (score >= 70) await this.unlockAchievement(userId, 'score_70');
  }

  async checkQuestionAchievements(userId: string) {
    const count = await this.prisma.examAnswer.count({ where: { session: { userId } } });
    const questionAchievements: Record<number, string> = {
      10: 'questions_10',
      50: 'questions_50',
      100: 'questions_100',
      500: 'questions_500',
      1000: 'questions_1000',
    };
    const key = questionAchievements[count];
    if (key) await this.unlockAchievement(userId, key);
  }

  // ─── Challenges ───────────────────────────────────────────────────────────

  async getActiveChallenges() {
    const now = new Date();
    return this.prisma.challenge.findMany({
      where: { startsAt: { lte: now }, endsAt: { gte: now } },
      include: { _count: { select: { entries: true } } },
      orderBy: { endsAt: 'asc' },
    });
  }

  async joinChallenge(userId: string, challengeId: string) {
    return this.prisma.challengeEntry.upsert({
      where: { challengeId_userId: { challengeId, userId } },
      create: { challengeId, userId },
      update: {},
    });
  }

  async updateChallengeProgress(userId: string, challengeId: string, increment: number) {
    return this.prisma.challengeEntry.updateMany({
      where: { challengeId, userId },
      data: { progress: { increment } },
    });
  }

  async getChallengeLeaderboard(challengeId: string, limit = 10) {
    return this.prisma.challengeEntry.findMany({
      where: { challengeId },
      include: { user: { select: { id: true, name: true, avatarUrl: true } } },
      orderBy: { progress: 'desc' },
      take: limit,
    });
  }

  // ─── Weekly Leaderboard Reset (Cron: Monday 00:00 WAT) ───────────────────

  @Cron('0 0 * * 1', { timeZone: 'Africa/Lagos' })
  async resetWeeklyLeaderboard() {
    this.logger.log('Resetting weekly leaderboard...');

    // Archive top 10 before reset
    const top10 = await this.getLeaderboard('national', undefined, 10);
    this.logger.log(`Weekly winners: ${top10.map((u) => u.name).join(', ')}`);

    // Clear all leaderboard keys
    const keys = await this.redis.keys('leaderboard:*');
    if (keys.length > 0) {
      await this.redis.del(...keys);
    }

    this.logger.log('Weekly leaderboard reset complete');
  }

  // ─── Streak Alert Cron (Daily 20:00 WAT) ─────────────────────────────────

  @Cron('0 20 * * *', { timeZone: 'Africa/Lagos' })
  async sendStreakAlerts() {
    this.logger.log('Checking streak alerts...');

    // Find users whose lastActiveAt is NOT today (WAT) but have a streak > 0
    const todayWAT = this.toDateString(new Date());
    const startOfTodayUTC = new Date(`${todayWAT}T00:00:00+01:00`); // WAT = UTC+1

    const atRiskUsers = await this.prisma.user.findMany({
      where: {
        streakCurrent: { gt: 0 },
        lastActiveAt: { lt: startOfTodayUTC }, // haven't been active today (WAT)
        fcmToken: { not: null },
      },
      select: { id: true, streakCurrent: true },
      take: 1000,
    });

    for (const user of atRiskUsers) {
      await this.prisma.notification.create({
        data: {
          userId: user.id,
          type: 'STREAK_ALERT',
          title: '🔥 Your streak is at risk!',
          body: `You haven't practiced today. Keep your ${user.streakCurrent}-day streak alive!`,
          dataJson: {},
        },
      }).catch(() => {});
    }

    this.logger.log(`Streak alerts queued for ${atRiskUsers.length} users`);
  }

  // ─── Daily Drills Cron (06:00 WAT) ───────────────────────────────────────

  @Cron('0 6 * * *', { timeZone: 'Africa/Lagos' })
  async generateDailyDrills() {
    this.logger.log('Generating daily drills for active users...');
    const activeUsers = await this.prisma.user.findMany({
      where: {
        lastActiveAt: { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
      },
      select: { id: true },
      take: 5000,
    });
    this.logger.log(`Daily drills will be generated for ${activeUsers.length} users on first request`);
    // Actual drill generation happens lazily on GET /drills/today
    // This cron just logs the count; pre-generation can be added here if needed
  }
}
