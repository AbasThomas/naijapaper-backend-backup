/**
 * Streak simulation script — tests all streak scenarios directly against the DB
 * Run with: npx tsx streak-sim.ts
 */
import 'dotenv/config';
import pg from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter } as any);

// ── Replicate the exact updateStreak logic from gamification.service.ts ──────
function toDateString(date: Date): string {
  const wat = new Date(date.getTime() + 60 * 60 * 1000); // UTC+1
  return wat.toISOString().slice(0, 10);
}

async function updateStreak(userId: string, simulatedNow?: Date) {
  const now = simulatedNow || new Date();
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { lastActiveAt: true, streakCurrent: true, streakLongest: true },
  });

  const todayDate = toDateString(now);
  const lastActive = user?.lastActiveAt;
  const lastActiveDate = lastActive ? toDateString(lastActive) : null;

  let newStreak = user?.streakCurrent || 0;

  if (!lastActiveDate) {
    newStreak = 1;
  } else if (lastActiveDate === todayDate) {
    // Already active today — no change
  } else {
    const yesterday = toDateString(new Date(now.getTime() - 24 * 60 * 60 * 1000));
    if (lastActiveDate === yesterday) {
      newStreak += 1;
    } else {
      newStreak = 1; // Missed a day
    }
  }

  const newLongest = Math.max(newStreak, user?.streakLongest || 0);

  await prisma.user.update({
    where: { id: userId },
    data: { streakCurrent: newStreak, streakLongest: newLongest, lastActiveAt: now },
  });

  return { streakCurrent: newStreak, streakLongest: newLongest };
}

// ── Test helper ───────────────────────────────────────────────────────────────
let passed = 0; let failed = 0;
function check(label: string, actual: number, expected: number) {
  if (actual === expected) {
    console.log(`  ✅ PASS  ${label}: got ${actual}`);
    passed++;
  } else {
    console.log(`  ❌ FAIL  ${label}: expected ${expected}, got ${actual}`);
    failed++;
  }
}

// ── Day simulation helper ─────────────────────────────────────────────────────
function daysAgo(n: number): Date {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(12, 0, 0, 0); // noon WAT
  return d;
}

async function main() {
  console.log('\n🧪 NaijaPaper Streak Logic Tests\n');

  // Create a test user
  const testUser = await prisma.user.create({
    data: {
      phone: `+2349${Date.now().toString().slice(-9)}`,
      referralCode: `TEST${Date.now().toString().slice(-4)}`,
    },
  });
  const uid = testUser.id;
  console.log(`Test user: ${uid}\n`);

  // ── Scenario 1: First activity ──────────────────────────────────────────────
  console.log('=== SCENARIO 1: First activity (no lastActiveAt) ===');
  const s1 = await updateStreak(uid);
  check('streak starts at 1', s1.streakCurrent, 1);
  check('longest starts at 1', s1.streakLongest, 1);

  // ── Scenario 2: Same day (no increment) ────────────────────────────────────
  console.log('\n=== SCENARIO 2: Same day second activity ===');
  const s2 = await updateStreak(uid); // same "now"
  check('streak stays at 1 (same day)', s2.streakCurrent, 1);

  // ── Scenario 3: Yesterday → increment ──────────────────────────────────────
  console.log('\n=== SCENARIO 3: Yesterday activity → streak increments ===');
  await prisma.user.update({ where: { id: uid }, data: { lastActiveAt: daysAgo(1) } });
  const s3 = await updateStreak(uid);
  check('streak increments to 2', s3.streakCurrent, 2);
  check('longest updates to 2', s3.streakLongest, 2);

  // ── Scenario 4: Same day again (no increment) ───────────────────────────────
  console.log('\n=== SCENARIO 4: Same day again ===');
  const s4 = await updateStreak(uid);
  check('streak stays at 2 (same day)', s4.streakCurrent, 2);

  // ── Scenario 5: Yesterday again → increment to 3 ───────────────────────────
  console.log('\n=== SCENARIO 5: Yesterday again → streak increments to 3 ===');
  await prisma.user.update({ where: { id: uid }, data: { lastActiveAt: daysAgo(1) } });
  const s5 = await updateStreak(uid);
  check('streak increments to 3', s5.streakCurrent, 3);
  check('longest updates to 3', s5.streakLongest, 3);

  // ── Scenario 6: Missed 2 days → reset ──────────────────────────────────────
  console.log('\n=== SCENARIO 6: Missed 2 days → streak RESETS ===');
  await prisma.user.update({ where: { id: uid }, data: { lastActiveAt: daysAgo(2) } });
  const s6 = await updateStreak(uid);
  check('streak resets to 1', s6.streakCurrent, 1);
  check('longest preserved at 3', s6.streakLongest, 3);

  // ── Scenario 7: Missed 7 days → reset ──────────────────────────────────────
  console.log('\n=== SCENARIO 7: Missed 7 days → streak RESETS ===');
  await prisma.user.update({ where: { id: uid }, data: { lastActiveAt: daysAgo(7) } });
  const s7 = await updateStreak(uid);
  check('streak resets to 1 after 7 days', s7.streakCurrent, 1);
  check('longest still preserved at 3', s7.streakLongest, 3);

  // ── Scenario 8: Midnight edge case (11pm → 1am next day) ───────────────────
  console.log('\n=== SCENARIO 8: Midnight edge case (11pm WAT → 1am WAT next day) ===');
  // lastActiveAt = yesterday at 23:00 WAT (22:00 UTC)
  const yesterday2300WAT = new Date();
  yesterday2300WAT.setDate(yesterday2300WAT.getDate() - 1);
  yesterday2300WAT.setUTCHours(22, 0, 0, 0); // 23:00 WAT
  await prisma.user.update({ where: { id: uid }, data: { lastActiveAt: yesterday2300WAT } });
  // "now" = today at 01:00 WAT (00:00 UTC)
  const today0100WAT = new Date();
  today0100WAT.setUTCHours(0, 0, 0, 0); // 01:00 WAT
  const s8 = await updateStreak(uid, today0100WAT);
  check('midnight edge: 11pm→1am increments streak', s8.streakCurrent, 2);

  // ── Scenario 9: Streak alert logic ─────────────────────────────────────────
  console.log('\n=== SCENARIO 9: Streak alert — who gets alerted? ===');
  // Set lastActiveAt to yesterday
  await prisma.user.update({ where: { id: uid }, data: { lastActiveAt: daysAgo(1), streakCurrent: 5 } });
  const todayWAT = toDateString(new Date());
  const startOfTodayUTC = new Date(`${todayWAT}T00:00:00+01:00`);
  const atRisk = await prisma.user.findMany({
    where: { id: uid, streakCurrent: { gt: 0 }, lastActiveAt: { lt: startOfTodayUTC } },
  });
  check('at-risk user found by alert query', atRisk.length, 1);

  // Active today should NOT be in alert list
  await prisma.user.update({ where: { id: uid }, data: { lastActiveAt: new Date() } });
  const notAtRisk = await prisma.user.findMany({
    where: { id: uid, streakCurrent: { gt: 0 }, lastActiveAt: { lt: startOfTodayUTC } },
  });
  check('active-today user NOT in alert list', notAtRisk.length, 0);

  // ── Scenario 10: Streak expiry — missed day resets, not just pauses ─────────
  console.log('\n=== SCENARIO 10: Streak expiry is permanent (not paused) ===');
  // Set both streakCurrent AND streakLongest to 10 to simulate a real 10-day streak
  await prisma.user.update({ where: { id: uid }, data: { lastActiveAt: daysAgo(2), streakCurrent: 10, streakLongest: 10 } });
  const s10 = await updateStreak(uid);
  check('streak of 10 resets to 1 after missing 2 days', s10.streakCurrent, 1);
  check('longest preserved at 10', s10.streakLongest, 10);

  // ── Cleanup ─────────────────────────────────────────────────────────────────
  await prisma.user.delete({ where: { id: uid } });

  // ── Summary ──────────────────────────────────────────────────────────────────
  console.log('\n==================================================');
  const color = failed === 0 ? '\x1b[32m' : '\x1b[33m';
  console.log(`${color}RESULT: ${passed} PASSED  |  ${failed} FAILED  |  ${passed + failed} TOTAL\x1b[0m`);
  console.log('==================================================\n');

  if (failed > 0) process.exit(1);
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
