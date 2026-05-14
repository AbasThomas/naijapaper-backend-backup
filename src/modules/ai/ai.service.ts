import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { Observable, Subject } from 'rxjs';
import axios from 'axios';

const PIDGIN_SYSTEM_PROMPT = `You are NaijaBot, a patient and encouraging Nigerian exam prep tutor. 
Explain things in simple Nigerian Pidgin English. Use common Nigerian examples and references. 
Be warm, funny when appropriate, and always encouraging. 
When explaining past questions, break it down step by step.
Use phrases like "Oya listen", "E simple like this", "No worry", "You go pass this exam!".
Always end with an encouraging message in Pidgin.`;

const ENGLISH_SYSTEM_PROMPT = `You are NaijaBot, an expert Nigerian exam preparation tutor specializing in WAEC, JAMB, NECO, and professional certifications.
Explain concepts clearly and step-by-step. Use Nigerian curriculum examples.
Be encouraging and supportive. Reference past question patterns when relevant.
Always end with a motivating message for the student.`;

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
  ) {}

  // ─── Explain Question (SSE) ──────────────────────────────────────────────

  async explainQuestion(
    questionId: string,
    language: 'en' | 'pidgin' = 'en',
  ): Promise<Observable<MessageEvent>> {
    // Check cache first
    const cached = await this.prisma.aiExplanationCache.findUnique({
      where: { questionId_language: { questionId, language: language === 'pidgin' ? 'PIDGIN' : 'ENGLISH' } },
    });

    const subject = new Subject<MessageEvent>();

    if (cached) {
      // Stream cached response
      this.streamText(cached.explanation, subject);
      return subject.asObservable();
    }

    const question = await this.prisma.question.findUnique({
      where: { id: questionId },
      include: { subject: true, topic: true },
    });

    if (!question) {
      subject.error(new BadRequestException('Question not found'));
      return subject.asObservable();
    }

    const prompt = this.buildExplainPrompt(question, language);
    const systemPrompt = language === 'pidgin' ? PIDGIN_SYSTEM_PROMPT : ENGLISH_SYSTEM_PROMPT;

    this.streamAiResponse(systemPrompt, prompt, subject, async (fullText) => {
      // Cache the explanation
      await this.prisma.aiExplanationCache.upsert({
        where: { questionId_language: { questionId, language: language === 'pidgin' ? 'PIDGIN' : 'ENGLISH' } },
        create: {
          questionId,
          language: language === 'pidgin' ? 'PIDGIN' : 'ENGLISH',
          explanation: fullText,
          provider: this.config.get('AI_PRIMARY_PROVIDER', 'gemini'),
        },
        update: { explanation: fullText },
      });
    });

    return subject.asObservable();
  }

  // ─── Chat (SSE) ──────────────────────────────────────────────────────────

  async chat(
    userId: string,
    chatId: string,
    message: string,
    language: 'en' | 'pidgin' = 'en',
  ): Promise<Observable<MessageEvent>> {
    const subject = new Subject<MessageEvent>();

    // Save user message
    await this.prisma.aiMessage.create({
      data: { chatId, role: 'USER', content: message, language: language === 'pidgin' ? 'PIDGIN' : 'ENGLISH' },
    });

    // Get conversation history (last 10 messages)
    const history = await this.prisma.aiMessage.findMany({
      where: { chatId },
      orderBy: { createdAt: 'asc' },
      take: 10,
    });

    const messages = history.map((m) => ({
      role: m.role === 'USER' ? 'user' : 'model',
      parts: [{ text: m.content }],
    }));

    const systemPrompt = language === 'pidgin' ? PIDGIN_SYSTEM_PROMPT : ENGLISH_SYSTEM_PROMPT;

    this.streamAiResponse(systemPrompt, message, subject, async (fullText) => {
      await this.prisma.aiMessage.create({
        data: {
          chatId,
          role: 'ASSISTANT',
          content: fullText,
          language: language === 'pidgin' ? 'PIDGIN' : 'ENGLISH',
        },
      });
    }, messages);

    return subject.asObservable();
  }

  // ─── Generate Study Plan ─────────────────────────────────────────────────

  async generateStudyPlan(userId: string, examDate: Date, weakTopics: string[]): Promise<any> {
    const daysUntilExam = Math.ceil((examDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
    const days = Math.min(daysUntilExam, 30);

    const prompt = `Create a ${days}-day exam study plan for a Nigerian student.
Weak topics that need focus: ${weakTopics.join(', ')}.
Days until exam: ${daysUntilExam}.
Return a JSON array of ${days} objects, each with:
{ "day": number, "subject": string, "topics": string[], "taskType": "drill|mock|flashcards|review", "estimatedMinutes": number }
Return ONLY the JSON array, no other text.`;

    const response = await this.callAi('You are a Nigerian exam preparation expert.', prompt);
    
    try {
      const cleaned = response.replace(/```json|```/g, '').trim();
      return JSON.parse(cleaned);
    } catch {
      return [];
    }
  }

  // ─── Moderate Chat Message ────────────────────────────────────────────────

  async moderateMessage(message: string, subject: string): Promise<{ safe: boolean; correction?: string }> {
    const prompt = `A student sent this message in a ${subject} study group: "${message}"
Check if this contains any factual errors about ${subject}.
If correct or opinion, respond: {"safe": true}
If factual error, respond: {"safe": false, "correction": "correct explanation here"}
Return ONLY valid JSON.`;

    try {
      const response = await this.callAi('You are a Nigerian exam content moderator.', prompt);
      const cleaned = response.replace(/```json|```/g, '').trim();
      return JSON.parse(cleaned);
    } catch {
      return { safe: true };
    }
  }

  // ─── AI Proctor Analysis ──────────────────────────────────────────────────

  async generateProctorAnalysis(sessionId: string): Promise<any> {
    const session = await this.prisma.examSession.findUnique({
      where: { id: sessionId },
      include: {
        examAnswers: {
          include: { question: { include: { topic: true } } },
        },
      },
    });

    if (!session) return null;

    const wrongAnswers = session.examAnswers.filter((a) => !a.isCorrect);
    const topicErrors: Record<string, number> = {};
    wrongAnswers.forEach((a) => {
      const topic = a.question.topic?.name || 'General';
      topicErrors[topic] = (topicErrors[topic] || 0) + 1;
    });

    const weakestTopics = Object.entries(topicErrors)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5)
      .map(([topic, errors]) => ({ topic, errors }));

    const prompt = `A Nigerian student just completed an exam. Score: ${session.score?.toFixed(1)}%.
Weakest topics: ${weakestTopics.map((t) => t.topic).join(', ')}.
Write a 3-sentence encouraging analysis in plain English about what they should focus on.
Then return JSON: {
  "narrative": "...",
  "priorityAreas": [{"topic": "...", "accuracy": number, "level": "critical|needs_work|strong", "action": "..."}]
}
Return ONLY valid JSON.`;

    try {
      const response = await this.callAi('You are a supportive Nigerian exam coach.', prompt);
      const cleaned = response.replace(/```json|```/g, '').trim();
      return JSON.parse(cleaned);
    } catch {
      return {
        narrative: 'Keep studying and you will improve!',
        priorityAreas: weakestTopics.map((t) => ({
          topic: t.topic,
          accuracy: 0,
          level: 'needs_work',
          action: `Practice more ${t.topic} questions`,
        })),
      };
    }
  }

  // ─── Chat Management ──────────────────────────────────────────────────────

  async getChats(userId: string) {
    return this.prisma.aiChat.findMany({
      where: { userId },
      include: {
        messages: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async createChat(userId: string, subjectId?: string) {
    return this.prisma.aiChat.create({ data: { userId, subjectId } });
  }

  async generateFlashcardsFromTopic(userId: string, subjectId: string, topicName: string) {
    const questions = await this.prisma.question.findMany({
      where: { subjectId, topic: { name: { contains: topicName, mode: 'insensitive' } } },
      take: 20,
    });
    const deck = await this.prisma.flashcardDeck.create({
      data: { userId, subjectId, name: `${topicName} Flashcards`, isAiGenerated: true },
    });
    const cards = questions.map((q) => ({
      deckId: deck.id,
      questionId: q.id,
      frontText: q.questionText,
      backText: `${q.correctAnswer}: ${q.explanationEn || 'See explanation'}`,
    }));
    await this.prisma.flashcardCard.createMany({ data: cards });
    return { deck, cardCount: cards.length };
  }

  // ─── Core AI Calling ──────────────────────────────────────────────────────

  private async callAi(systemPrompt: string, userPrompt: string): Promise<string> {
    const primary = this.config.get('AI_PRIMARY_PROVIDER', 'gemini');
    try {
      if (primary === 'gemini') {
        return await this.callGemini(systemPrompt, userPrompt);
      } else {
        return await this.callGrok(systemPrompt, userPrompt);
      }
    } catch (primaryError) {
      this.logger.warn(`Primary AI (${primary}) failed, falling back...`);
      try {
        if (primary === 'gemini') {
          return await this.callGrok(systemPrompt, userPrompt);
        } else {
          return await this.callGemini(systemPrompt, userPrompt);
        }
      } catch (fallbackError) {
        this.logger.error('Both AI providers failed');
        throw new Error('AI service temporarily unavailable');
      }
    }
  }

  private async callGemini(systemPrompt: string, userPrompt: string): Promise<string> {
    const apiKey = this.config.get('GEMINI_API_KEY');
    const model = this.config.get('GEMINI_MODEL', 'gemini-1.5-flash');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;

    const response = await axios.post(url, {
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: { maxOutputTokens: 1024, temperature: 0.7 },
    });

    return response.data.candidates[0].content.parts[0].text;
  }

  private async callGrok(systemPrompt: string, userPrompt: string): Promise<string> {
    const apiKey = this.config.get('GROK_API_KEY');
    const baseUrl = this.config.get('GROK_BASE_URL', 'https://api.x.ai/v1');
    const model = this.config.get('GROK_MODEL', 'grok-beta');

    const response = await axios.post(
      `${baseUrl}/chat/completions`,
      {
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        max_tokens: 1024,
        temperature: 0.7,
      },
      { headers: { Authorization: `Bearer ${apiKey}` } },
    );

    return response.data.choices[0].message.content;
  }

  private async streamAiResponse(
    systemPrompt: string,
    userPrompt: string,
    subject: Subject<MessageEvent>,
    onComplete?: (fullText: string) => Promise<void>,
    history?: any[],
  ) {
    const primary = this.config.get('AI_PRIMARY_PROVIDER', 'gemini');
    try {
      if (primary === 'gemini') {
        await this.streamGemini(systemPrompt, userPrompt, subject, onComplete, history);
      } else {
        await this.streamGrok(systemPrompt, userPrompt, subject, onComplete);
      }
    } catch (primaryError) {
      this.logger.warn(`Primary AI streaming failed, falling back...`);
      try {
        if (primary === 'gemini') {
          await this.streamGrok(systemPrompt, userPrompt, subject, onComplete);
        } else {
          await this.streamGemini(systemPrompt, userPrompt, subject, onComplete, history);
        }
      } catch {
        subject.error(new Error('AI service unavailable'));
      }
    }
  }

  private async streamGemini(
    systemPrompt: string,
    userPrompt: string,
    subject: Subject<MessageEvent>,
    onComplete?: (text: string) => Promise<void>,
    history?: any[],
  ) {
    const apiKey = this.config.get('GEMINI_API_KEY');
    const model = this.config.get('GEMINI_MODEL', 'gemini-1.5-flash');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${apiKey}`;

    const contents = history
      ? [...history, { role: 'user', parts: [{ text: userPrompt }] }]
      : [{ role: 'user', parts: [{ text: userPrompt }] }];

    const response = await axios.post(
      url,
      {
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: { maxOutputTokens: 1024, temperature: 0.7 },
      },
      { responseType: 'stream' },
    );

    let fullText = '';
    response.data.on('data', (chunk: Buffer) => {
      const lines = chunk.toString().split('\n');
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6));
            const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
            if (text) {
              fullText += text;
              subject.next({ data: text } as MessageEvent);
            }
          } catch {}
        }
      }
    });

    response.data.on('end', async () => {
      subject.next({ data: '[DONE]' } as MessageEvent);
      subject.complete();
      if (onComplete) await onComplete(fullText);
    });

    response.data.on('error', (err: Error) => subject.error(err));
  }

  private async streamGrok(
    systemPrompt: string,
    userPrompt: string,
    subject: Subject<MessageEvent>,
    onComplete?: (text: string) => Promise<void>,
  ) {
    const apiKey = this.config.get('GROK_API_KEY');
    const baseUrl = this.config.get('GROK_BASE_URL', 'https://api.x.ai/v1');
    const model = this.config.get('GROK_MODEL', 'grok-beta');

    const response = await axios.post(
      `${baseUrl}/chat/completions`,
      {
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        stream: true,
        max_tokens: 1024,
      },
      {
        headers: { Authorization: `Bearer ${apiKey}` },
        responseType: 'stream',
      },
    );

    let fullText = '';
    response.data.on('data', (chunk: Buffer) => {
      const lines = chunk.toString().split('\n');
      for (const line of lines) {
        if (line.startsWith('data: ') && line !== 'data: [DONE]') {
          try {
            const data = JSON.parse(line.slice(6));
            const text = data?.choices?.[0]?.delta?.content || '';
            if (text) {
              fullText += text;
              subject.next({ data: text } as MessageEvent);
            }
          } catch {}
        }
      }
    });

    response.data.on('end', async () => {
      subject.next({ data: '[DONE]' } as MessageEvent);
      subject.complete();
      if (onComplete) await onComplete(fullText);
    });

    response.data.on('error', (err: Error) => subject.error(err));
  }

  private streamText(text: string, subject: Subject<MessageEvent>) {
    const words = text.split(' ');
    let i = 0;
    const interval = setInterval(() => {
      if (i < words.length) {
        subject.next({ data: words[i] + ' ' } as MessageEvent);
        i++;
      } else {
        subject.next({ data: '[DONE]' } as MessageEvent);
        subject.complete();
        clearInterval(interval);
      }
    }, 30);
  }

  private buildExplainPrompt(question: any, language: string): string {
    return `Explain this ${question.subject?.name} question:

Question: ${question.questionText}
A) ${question.optionA}
B) ${question.optionB}
C) ${question.optionC}
D) ${question.optionD}
Correct Answer: ${question.correctAnswer}
${question.topic ? `Topic: ${question.topic.name}` : ''}
${question.year ? `Year: ${question.year}` : ''}

${language === 'pidgin' ? 'Explain am for Pidgin English, step by step.' : 'Explain the correct answer step by step.'}`;
  }
}
