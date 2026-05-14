import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import * as pg from 'pg';
import 'dotenv/config';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter } as any);

async function main() {
  console.log('🌱 Seeding NaijaPaper database...');

  // ─── Subjects ──────────────────────────────────────────────────────────────
  const subjectsData = [
    { name: 'English Language', examTypes: ['WAEC', 'JAMB', 'NECO', 'POST_UTME'] },
    { name: 'Mathematics', examTypes: ['WAEC', 'JAMB', 'NECO', 'POST_UTME'] },
    { name: 'Biology', examTypes: ['WAEC', 'JAMB', 'NECO', 'POST_UTME'] },
    { name: 'Chemistry', examTypes: ['WAEC', 'JAMB', 'NECO', 'POST_UTME'] },
    { name: 'Physics', examTypes: ['WAEC', 'JAMB', 'NECO', 'POST_UTME'] },
    { name: 'Economics', examTypes: ['WAEC', 'JAMB', 'NECO'] },
    { name: 'Government', examTypes: ['WAEC', 'JAMB', 'NECO'] },
    { name: 'Literature in English', examTypes: ['WAEC', 'JAMB', 'NECO'] },
    { name: 'Geography', examTypes: ['WAEC', 'JAMB', 'NECO'] },
    { name: 'Agricultural Science', examTypes: ['WAEC', 'JAMB', 'NECO'] },
    { name: 'Commerce', examTypes: ['WAEC', 'JAMB'] },
    { name: 'Accounting', examTypes: ['WAEC', 'JAMB', 'ICAN'] },
    { name: 'Further Mathematics', examTypes: ['WAEC', 'JAMB'] },
    { name: 'Technical Drawing', examTypes: ['WAEC'] },
    { name: 'CRS/IRS', examTypes: ['WAEC', 'JAMB', 'NECO'] },
  ];

  for (const subjectData of subjectsData) {
    const subject = await prisma.subject.upsert({
      where: { name: subjectData.name },
      create: {
        name: subjectData.name,
        examTypes: subjectData.examTypes as any,
        downloadSizeMb: Math.random() * 50 + 10,
      },
      update: {},
    });

    // ─── Topics ────────────────────────────────────────────────────────────
    const topicsMap: Record<string, string[]> = {
      'English Language': [
        'Comprehension', 'Summary', 'Lexis and Structure', 'Oral English',
        'Essay Writing', 'Letter Writing', 'Speech Work', 'Figures of Speech',
      ],
      'Mathematics': [
        'Number and Numeration', 'Algebra', 'Geometry', 'Trigonometry',
        'Statistics', 'Calculus', 'Vectors', 'Logarithms', 'Mensuration',
      ],
      'Biology': [
        'Cell Biology', 'Genetics', 'Ecology', 'Evolution', 'Nutrition',
        'Reproduction', 'Transport System', 'Excretion', 'Coordination',
      ],
      'Chemistry': [
        'Atomic Structure', 'Chemical Bonding', 'Organic Chemistry', 'Electrochemistry',
        'Acids Bases and Salts', 'Kinetics', 'Equilibrium', 'Periodic Table',
      ],
      'Physics': [
        'Mechanics', 'Thermodynamics', 'Waves', 'Optics', 'Electricity',
        'Magnetism', 'Modern Physics', 'Measurement', 'Nuclear Physics',
      ],
      'Economics': [
        'Demand and Supply', 'National Income', 'Money and Banking', 'International Trade',
        'Market Structures', 'Labour', 'Production', 'Population',
      ],
    };

    const topics = topicsMap[subjectData.name] || ['General'];
    for (let i = 0; i < topics.length; i++) {
      await prisma.topic.upsert({
        where: { subjectId_name: { subjectId: subject.id, name: topics[i] } },
        create: { subjectId: subject.id, name: topics[i], syllabusPosition: i + 1 },
        update: {},
      });
    }
  }

  console.log('✅ Subjects and topics seeded');

  // ─── Sample Questions ──────────────────────────────────────────────────────
  const mathSubject = await prisma.subject.findUnique({ where: { name: 'Mathematics' } });
  const algebraTopic = await prisma.topic.findFirst({
    where: { subjectId: mathSubject!.id, name: 'Algebra' },
  });

  const sampleQuestions = [
    {
      subjectId: mathSubject!.id,
      topicId: algebraTopic!.id,
      year: 2023,
      difficulty: 'MEDIUM' as any,
      questionText: 'If 2x + 3 = 11, find the value of x.',
      optionA: '2', optionB: '3', optionC: '4', optionD: '5',
      correctAnswer: 'C',
      explanationEn: 'Subtract 3 from both sides: 2x = 8. Divide by 2: x = 4.',
      explanationPidgin: 'Minus 3 from both sides: 2x = 8. Divide by 2: x = 4. E simple like that!',
    },
    {
      subjectId: mathSubject!.id,
      topicId: algebraTopic!.id,
      year: 2022,
      difficulty: 'HARD' as any,
      questionText: 'Solve for x: x² - 5x + 6 = 0',
      optionA: 'x = 2 or x = 3', optionB: 'x = 1 or x = 6',
      optionC: 'x = -2 or x = -3', optionD: 'x = 2 or x = -3',
      correctAnswer: 'A',
      explanationEn: 'Factorize: (x-2)(x-3) = 0. Therefore x = 2 or x = 3.',
      explanationPidgin: 'Break am down: (x-2)(x-3) = 0. So x = 2 or x = 3. Na so e be!',
    },
  ];

  for (const q of sampleQuestions) {
    await prisma.question.create({ data: q }).catch(() => {});
  }

  console.log('✅ Sample questions seeded');

  // ─── Achievements ──────────────────────────────────────────────────────────
  const achievements = [
    { key: 'first_drill', name: 'First Step', description: 'Complete your first daily drill', xpReward: 50 },
    { key: 'streak_3', name: '3-Day Starter', description: 'Maintain a 3-day streak', xpReward: 30 },
    { key: 'streak_7', name: '7-Day Warrior', description: 'Maintain a 7-day streak', xpReward: 100 },
    { key: 'streak_14', name: '2-Week Champion', description: 'Maintain a 14-day streak', xpReward: 200 },
    { key: 'streak_30', name: 'Monthly Champion', description: 'Maintain a 30-day streak', xpReward: 500 },
    { key: 'streak_60', name: '60-Day Legend', description: 'Maintain a 60-day streak', xpReward: 1000 },
    { key: 'streak_100', name: 'Century Streak', description: 'Maintain a 100-day streak', xpReward: 2000 },
    { key: 'first_mock', name: 'Exam Ready', description: 'Complete your first mock exam', xpReward: 75 },
    { key: 'mock_5', name: 'Mock Master', description: 'Complete 5 mock exams', xpReward: 200 },
    { key: 'mock_10', name: 'Exam Veteran', description: 'Complete 10 mock exams', xpReward: 350 },
    { key: 'mock_25', name: 'WAEC Overlord', description: 'Complete 25 mock exams', xpReward: 1000 },
    { key: 'mock_50', name: 'Exam Machine', description: 'Complete 50 mock exams', xpReward: 2500 },
    { key: 'score_70', name: 'Pass Mark', description: 'Score 70%+ on a mock exam', xpReward: 100 },
    { key: 'score_90', name: 'Excellence', description: 'Score 90%+ on a mock exam', xpReward: 300 },
    { key: 'score_100', name: 'Perfect Score', description: 'Score 100% on a mock exam', xpReward: 1000 },
    { key: 'questions_10', name: 'Getting Started', description: 'Answer 10 questions', xpReward: 20 },
    { key: 'questions_50', name: 'Fifty Strong', description: 'Answer 50 questions', xpReward: 75 },
    { key: 'questions_100', name: 'Century', description: 'Answer 100 questions', xpReward: 150 },
    { key: 'questions_500', name: 'Scholar', description: 'Answer 500 questions', xpReward: 500 },
    { key: 'questions_1000', name: 'Legend', description: 'Answer 1,000 questions', xpReward: 1500 },
    { key: 'community_first', name: 'Community Star', description: 'Post your first forum question', xpReward: 50 },
    { key: 'referral_first', name: 'Recruiter', description: 'Refer your first friend', xpReward: 200 },
    { key: 'all_green', name: 'Heatmap Hero', description: 'Turn all topics green in a subject', xpReward: 500 },
    { key: 'level_max', name: 'WAEC Overlord Supreme', description: 'Reach the maximum level', xpReward: 5000 },
  ];

  for (const a of achievements) {
    await prisma.achievement.upsert({
      where: { key: a.key },
      create: { ...a, unlockConditionJson: { key: a.key } },
      update: {},
    });
  }

  console.log('✅ Achievements seeded');

  // ─── Tracker Events ────────────────────────────────────────────────────────
  const trackerEvents = [
    {
      type: 'EXAM' as any,
      title: 'WAEC SSCE May/June 2026',
      body: 'West African Senior School Certificate Examination',
      deadline: new Date('2026-02-28'),
      registrationOpen: new Date('2026-01-10'),
      registrationClose: new Date('2026-02-28'),
      examDay: new Date('2026-04-14'),
      officialUrl: 'https://waec.org.ng',
    },
    {
      type: 'EXAM' as any,
      title: 'JAMB UTME 2026',
      body: 'Joint Admissions and Matriculation Board Unified Tertiary Matriculation Examination',
      deadline: new Date('2026-03-15'),
      registrationOpen: new Date('2026-01-20'),
      registrationClose: new Date('2026-03-15'),
      examDay: new Date('2026-04-20'),
      officialUrl: 'https://jamb.gov.ng',
    },
    {
      type: 'SCHOLARSHIP' as any,
      title: 'MTN Foundation STEM Scholarship 2026',
      body: 'For undergraduate students studying Science, Technology, Engineering or Mathematics',
      deadline: new Date('2026-05-31'),
      officialUrl: 'https://mtnfoundation.com/scholarships',
      awardAmount: '₦200,000/year',
      eligibility: ['Nigerian citizen', 'CGPA 3.5+', 'STEM course'],
    },
  ];

  for (const event of trackerEvents) {
    await prisma.trackerEvent.create({ data: event }).catch(() => {});
  }

  console.log('✅ Tracker events seeded');
  console.log('🎉 Database seeding complete!');
}

main()
  .catch((e) => {
    console.error('Seed failed:', e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
