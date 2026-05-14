import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { R2UploadService } from '../../common/services/r2-upload.service';

@Injectable()
export class ReportsService {
  private readonly logger = new Logger(ReportsService.name);

  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
    private r2: R2UploadService,
  ) {}

  async generateProgressReport(studentId: string): Promise<{ pdfUrl: string }> {
    const [student, recentMocks, weakTopics, achievements] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: studentId },
        select: {
          name: true,
          examTarget: true,
          examDate: true,
          streakCurrent: true,
          streakLongest: true,
          xpTotal: true,
        },
      }),
      this.prisma.examSession.findMany({
        where: { userId: studentId, status: 'SUBMITTED' },
        orderBy: { submittedAt: 'desc' },
        take: 5,
        select: {
          score: true,
          submittedAt: true,
          examType: true,
          totalQuestions: true,
          correctCount: true,
          percentile: true,
        },
      }),
      this.prisma.userProgress.findMany({
        where: { userId: studentId, accuracyPct: { lt: 60 } },
        include: { topic: { select: { name: true } } },
        orderBy: { accuracyPct: 'asc' },
        take: 5,
      }),
      this.prisma.userAchievement.count({ where: { userId: studentId } }),
    ]);

    const html = this.buildReportHtml({ student, recentMocks, weakTopics, achievements });

    try {
      // Dynamic import to avoid issues if puppeteer isn't available in all envs
      const puppeteer = await import('puppeteer');
      const browser = await puppeteer.default.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
      });
      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: 'networkidle0' });
      const pdfBuffer = await page.pdf({ format: 'A4', printBackground: true });
      await browser.close();

      // Upload to R2
      const pdfUrl = await this.r2.uploadBuffer(
        Buffer.from(pdfBuffer),
        'application/pdf',
        'reports',
      );

      this.logger.log(`PDF report generated for student ${studentId}: ${pdfUrl}`);
      return { pdfUrl };
    } catch (e) {
      this.logger.error('PDF generation failed, returning HTML fallback:', e.message);
      // Return a data endpoint as fallback
      return { pdfUrl: `${this.config.get('APP_URL')}/api/v1/reports/html/${studentId}` };
    }
  }

  private buildReportHtml(data: {
    student: any;
    recentMocks: any[];
    weakTopics: any[];
    achievements: number;
  }): string {
    const { student, recentMocks, weakTopics, achievements } = data;
    const avgScore =
      recentMocks.length > 0
        ? (recentMocks.reduce((s, m) => s + (m.score || 0), 0) / recentMocks.length).toFixed(1)
        : '0';

    const daysUntilExam = student?.examDate
      ? Math.ceil((new Date(student.examDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
      : null;

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>NaijaPaper Progress Report</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Segoe UI', Arial, sans-serif; color: #333; background: #fff; padding: 40px; }
    .header { background: #1A7A4A; color: white; padding: 24px 32px; border-radius: 12px; margin-bottom: 32px; }
    .header h1 { font-size: 24px; margin-bottom: 4px; }
    .header p { opacity: 0.85; font-size: 14px; }
    .stats-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-bottom: 32px; }
    .stat-card { background: #f8fffe; border: 1px solid #d4edda; border-radius: 10px; padding: 16px; text-align: center; }
    .stat-card .value { font-size: 28px; font-weight: 700; color: #1A7A4A; }
    .stat-card .label { font-size: 12px; color: #666; margin-top: 4px; }
    .section { margin-bottom: 28px; }
    .section h2 { font-size: 16px; font-weight: 600; color: #1A7A4A; border-bottom: 2px solid #1A7A4A; padding-bottom: 8px; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th { background: #1A7A4A; color: white; padding: 10px 12px; text-align: left; }
    td { padding: 9px 12px; border-bottom: 1px solid #eee; }
    tr:nth-child(even) td { background: #f9f9f9; }
    .score-good { color: #1A7A4A; font-weight: 600; }
    .score-bad { color: #e53e3e; font-weight: 600; }
    .weak-topic { display: flex; justify-content: space-between; align-items: center; padding: 8px 12px; background: #fff5f5; border-left: 3px solid #e53e3e; margin-bottom: 8px; border-radius: 4px; font-size: 13px; }
    .footer { margin-top: 40px; text-align: center; color: #999; font-size: 11px; border-top: 1px solid #eee; padding-top: 16px; }
    .badge { display: inline-block; background: #1A7A4A; color: white; padding: 2px 8px; border-radius: 12px; font-size: 11px; }
    ${daysUntilExam !== null && daysUntilExam <= 30 ? '.countdown { background: #fff3cd; border: 1px solid #ffc107; border-radius: 8px; padding: 12px 16px; margin-bottom: 24px; font-size: 14px; }' : ''}
  </style>
</head>
<body>
  <div class="header">
    <h1>📚 NaijaPaper Progress Report</h1>
    <p>${student?.name || 'Student'} &nbsp;·&nbsp; Target: ${student?.examTarget || 'N/A'} &nbsp;·&nbsp; Generated: ${new Date().toLocaleDateString('en-NG', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
  </div>

  ${daysUntilExam !== null ? `<div class="countdown">⏰ <strong>${daysUntilExam} days</strong> until your exam. Keep pushing!</div>` : ''}

  <div class="stats-grid">
    <div class="stat-card">
      <div class="value">${student?.streakCurrent || 0}</div>
      <div class="label">🔥 Current Streak</div>
    </div>
    <div class="stat-card">
      <div class="value">${student?.streakLongest || 0}</div>
      <div class="label">🏆 Longest Streak</div>
    </div>
    <div class="stat-card">
      <div class="value">${avgScore}%</div>
      <div class="label">📊 Avg Mock Score</div>
    </div>
    <div class="stat-card">
      <div class="value">${achievements}</div>
      <div class="label">🎖️ Achievements</div>
    </div>
  </div>

  <div class="section">
    <h2>Recent Mock Exams</h2>
    ${recentMocks.length > 0 ? `
    <table>
      <thead>
        <tr><th>Exam Type</th><th>Score</th><th>Correct</th><th>Percentile</th><th>Date</th></tr>
      </thead>
      <tbody>
        ${recentMocks.map((m) => `
        <tr>
          <td>${m.examType}</td>
          <td class="${(m.score || 0) >= 50 ? 'score-good' : 'score-bad'}">${(m.score || 0).toFixed(1)}%</td>
          <td>${m.correctCount}/${m.totalQuestions}</td>
          <td>${m.percentile ? m.percentile.toFixed(0) + 'th' : 'N/A'}</td>
          <td>${m.submittedAt ? new Date(m.submittedAt).toLocaleDateString('en-NG') : 'N/A'}</td>
        </tr>`).join('')}
      </tbody>
    </table>` : '<p style="color:#999;font-size:13px;">No mock exams completed yet.</p>'}
  </div>

  <div class="section">
    <h2>Topics Needing Attention</h2>
    ${weakTopics.length > 0
      ? weakTopics.map((t) => `
      <div class="weak-topic">
        <span>${t.topic?.name || 'Unknown Topic'}</span>
        <span class="score-bad">${t.accuracyPct.toFixed(0)}% accuracy</span>
      </div>`).join('')
      : '<p style="color:#1A7A4A;font-size:13px;">✅ All topics are performing well!</p>'}
  </div>

  <div class="footer">
    Generated by <strong>NaijaPaper</strong> — Nigeria's #1 Exam Prep Platform &nbsp;·&nbsp; naijapaper.com
  </div>
</body>
</html>`;
  }
}
