import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import {
  generateFlashcardsSmart,
  generateWeeklyInsightsSmart,
  parseSyllabusSmart,
  rebalanceScheduleSmart,
} from './src/lib/smartEngine';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/ai/syllabus-parse', async (req, res) => {
    const { rawText, currentDate, language } = req.body as {
      rawText?: string;
      currentDate?: string;
      language?: 'en' | 'bn';
    };
    if (!rawText || typeof rawText !== 'string' || rawText.trim().length < 4) {
      return res.status(400).json({
        error:
          language === 'bn'
            ? 'দয়া করে কমপক্ষে একটি কোর্স বা টাস্কের বিবরণ লিখুন।'
            : 'Please paste at least a short syllabus or assignment description.',
      });
    }

    const baseDate = currentDate || new Date().toISOString().slice(0, 10);
    const lang = language === 'bn' ? 'bn' : 'en';
    const trimmed = rawText.slice(0, 12000);

    try {
      const ai = getGeminiClient();
      if (!ai) {
        return res.json({ tasks: parseSyllabusSmart(trimmed, baseDate, lang), engine: 'free-local' });
      }

      const langRule =
        lang === 'bn'
          ? 'Write task titles and subtasks in natural Bengali (Bangla script), keeping course codes like CSE 310 in English.'
          : 'Write task titles and subtasks in concise, practical English.';

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Current date: ${baseDate}.
Extract actionable academic tasks, exams, and assignments from the following syllabus or course brief.
Break each major item into 2 to 5 concrete daily subtasks. ${langRule}

Text:
${trimmed}`,
        config: {
          systemInstruction:
            'You are an academic planning parser. Output strictly valid JSON matching the requested schema. Estimate realistic dueDate values in YYYY-MM-DD format if relative dates are given. goalHorizon must be one of daily, weekly, or monthly.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                courseCode: { type: Type.STRING },
                dueDate: { type: Type.STRING },
                weightagePercent: { type: Type.NUMBER },
                goalHorizon: { type: Type.STRING },
                subtasks: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ['title', 'courseCode', 'dueDate', 'weightagePercent', 'goalHorizon', 'subtasks'],
            },
          },
        },
      });

      const jsonStr = (response.text ?? '[]').trim();
      const parsed = JSON.parse(jsonStr);
      return res.json({ tasks: parsed, engine: 'gemini' });
    } catch {
      return res.json({ tasks: parseSyllabusSmart(trimmed, baseDate, lang), engine: 'free-local' });
    }
  });

  app.post('/api/ai/rebalance', async (req, res) => {
    const { tasks, dailyFocusGoalMinutes, currentDate, language } = req.body as {
      tasks?: Array<{ id: string; title: string; dueDate: string; weightagePercent: number; status: string }>;
      dailyFocusGoalMinutes?: number;
      currentDate?: string;
      language?: 'en' | 'bn';
    };
    if (!Array.isArray(tasks) || tasks.length === 0) {
      return res.status(400).json({ error: 'Provide pending tasks to rebalance.' });
    }
    const pending = tasks.filter((t) => t.status !== 'completed').slice(0, 20);
    if (pending.length === 0) {
      return res.json({ recommendations: [] });
    }

    const baseDate = currentDate || new Date().toISOString().slice(0, 10);
    const goalMin = dailyFocusGoalMinutes || 180;
    const lang = language === 'bn' ? 'bn' : 'en';

    try {
      const ai = getGeminiClient();
      if (!ai) {
        return res.json({
          recommendations: rebalanceScheduleSmart(pending, goalMin, baseDate, lang),
          engine: 'free-local',
        });
      }

      const langInstruction =
        lang === 'bn'
          ? 'Write each "reason" field in concise, natural Bengali (Bangla).'
          : 'Write each "reason" field in concise English.';

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Current date: ${baseDate}.
Student daily focus capacity: ${goalMin} minutes.
Pending tasks:
${JSON.stringify(pending)}

Rebalance the schedule across upcoming days so high-weightage and urgent items are prioritized without overloading any single day. ${langInstruction}`,
        config: {
          systemInstruction:
            'You are a burnout-aware academic scheduler. Output concise date recommendations in YYYY-MM-DD format.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                taskId: { type: Type.STRING },
                suggestedDate: { type: Type.STRING },
                reason: { type: Type.STRING },
              },
              required: ['taskId', 'suggestedDate', 'reason'],
            },
          },
        },
      });

      const jsonStr = (response.text ?? '[]').trim();
      const recommendations = JSON.parse(jsonStr);
      return res.json({ recommendations, engine: 'gemini' });
    } catch {
      return res.json({
        recommendations: rebalanceScheduleSmart(pending, goalMin, baseDate, lang),
        engine: 'free-local',
      });
    }
  });

  app.post('/api/ai/weekly-insight', async (req, res) => {
    const { language, ...summary } = req.body as {
      focusMinutes?: number;
      cleanSessions?: number;
      interruptedSessions?: number;
      urgesResisted?: number;
      topDistraction?: string;
      habitCompletionRate?: number;
      lateNightMinutes?: number;
      language?: 'en' | 'bn';
    };
    const lang = language === 'bn' ? 'bn' : 'en';

    try {
      const ai = getGeminiClient();
      if (!ai) {
        return res.json({
          insights: generateWeeklyInsightsSmart(summary, lang),
          engine: 'free-local',
        });
      }

      const langInstruction =
        lang === 'bn'
          ? 'Respond completely in natural, encouraging Bengali (Bangla script) for both title and action fields.'
          : 'Respond in concise, practical English.';

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Analyze this student's weekly productivity and digital balance summary and give 3 specific, empathetic, practical coaching takeaways:
${JSON.stringify(summary)}
${langInstruction}`,
        config: {
          systemInstruction:
            'You are a calm, practical academic & digital wellbeing coach. Avoid generic hype. Address screen addiction, urges resisted, relationship/messaging boundaries, and sleep health directly when relevant.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                action: { type: Type.STRING },
              },
              required: ['title', 'action'],
            },
          },
        },
      });

      const jsonStr = (response.text ?? '[]').trim();
      const insights = JSON.parse(jsonStr);
      return res.json({ insights, engine: 'gemini' });
    } catch {
      return res.json({
        insights: generateWeeklyInsightsSmart(summary, lang),
        engine: 'free-local',
      });
    }
  });

  app.post('/api/ai/flashcards', async (req, res) => {
    const { title, content, language } = req.body as {
      title?: string;
      content?: string;
      language?: 'en' | 'bn';
    };
    const lang = language === 'bn' ? 'bn' : 'en';
    const noteTitle = (title || '').trim();
    const noteContent = (content || '').trim();

    if (!noteTitle && !noteContent) {
      return res.status(400).json({
        error:
          lang === 'bn'
            ? 'ফ্ল্যাশকার্ড তৈরি করতে নোটে কিছু লিখুন।'
            : 'Write a topic or note content before generating flashcards.',
      });
    }

    try {
      const ai = getGeminiClient();
      if (!ai || noteContent.length < 20) {
        return res.json({
          cards: generateFlashcardsSmart(noteTitle || 'Study Note', noteContent || noteTitle, lang),
          engine: 'free-local',
        });
      }

      const langInstruction =
        lang === 'bn'
          ? 'Write both front questions and back answers in clear Bengali (Bangla), preserving technical English terms in parentheses where helpful.'
          : 'Write concise, high-yield active-recall questions and answers in English.';

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Course Note Title: ${noteTitle || 'Study Note'}
Notes:
${noteContent.slice(0, 8000)}

Create 5 to 8 crisp active-recall flashcards testing key concepts, definitions, or formulas from these notes. ${langInstruction}`,
        config: {
          systemInstruction:
            'You are an active-recall flashcard designer for university students. Output strictly valid JSON array of { front, back } items.',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                front: { type: Type.STRING },
                back: { type: Type.STRING },
              },
              required: ['front', 'back'],
            },
          },
        },
      });

      const jsonStr = (response.text ?? '[]').trim();
      const cards = JSON.parse(jsonStr);
      return res.json({ cards, engine: 'gemini' });
    } catch {
      return res.json({
        cards: generateFlashcardsSmart(noteTitle || 'Study Note', noteContent || noteTitle, lang),
        engine: 'free-local',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ScholarFlow server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
