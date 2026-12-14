import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import multer from 'multer';
import { GoogleGenAI } from '@google/genai';
import { createClient } from '@supabase/supabase-js';

const PORT = 3000;
const app = express();
app.set('trust proxy', 1);

const supabaseUrl = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
const supabaseKey = (
  process.env.SUPABASE_PUBLISHABLE_KEY ||
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();

const supabaseServer =
  supabaseUrl && supabaseKey
    ? createClient(supabaseUrl, supabaseKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      })
    : null;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// Ensure uploads directory exists
const uploadsDir = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

app.use(express.json({ limit: '20mb' }));

interface AuthenticatedRequest extends Request {
  uid?: string;
  userEmail?: string;
}

async function verifySupabaseToken(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token || !supabaseServer) {
    res.status(401).json({ error: 'تعذر التحقق من جلسة المستخدم عبر Supabase.' });
    return;
  }
  try {
    const { data, error } = await supabaseServer.auth.getUser(token);
    if (error || !data.user) {
      res.status(401).json({ error: 'انتهت صلاحية الجلسة، يرجى إعادة تسجيل الدخول.' });
      return;
    }
    req.uid = data.user.id;
    req.userEmail = data.user.email || '';
    next();
  } catch {
    res.status(401).json({ error: 'انتهت صلاحية الجلسة، يرجى إعادة تسجيل الدخول.' });
  }
}

// Configure secure file upload with strict MIME & extension allowlist
const ALLOWED_EXTS = new Set([
  '.jpg', '.jpeg', '.png', '.webp', '.gif',
  '.mp4', '.webm', '.mov',
  '.pdf', '.doc', '.docx',
]);

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ALLOWED_EXTS.has(ext) ? ext : '';
    if (!safeExt) {
      cb(new Error('نوع الملف غير مدعوم'), '');
      return;
    }
    cb(null, `${crypto.randomUUID()}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTS.has(ext)) {
      cb(new Error('يرجى رفع صورة أو فيديو أو ملف PDF أو Word فقط.'));
      return;
    }
    cb(null, true);
  },
});

function classifyFileType(ext: string): 'image' | 'video' | 'word' | 'pdf' {
  if (['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext)) return 'image';
  if (['.mp4', '.webm', '.mov'].includes(ext)) return 'video';
  if (['.doc', '.docx'].includes(ext)) return 'word';
  return 'pdf';
}

app.post('/api/uploads', verifySupabaseToken, (req: AuthenticatedRequest, res: Response) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'فشل رفع الملف.' });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'لم يتم إرفاق أي ملف.' });
      return;
    }
    const ext = path.extname(req.file.originalname).toLowerCase();
    res.json({
      url: `/uploads/${req.file.filename}`,
      fileName: req.file.originalname,
      fileType: classifyFileType(ext),
      size: req.file.size,
    });
  });
});

// Serve uploaded files safely with path traversal confinement
app.get('/uploads/:filename', (req: Request, res: Response) => {
  const safeName = path.basename(String(req.params.filename || ''));
  if (!safeName || safeName !== req.params.filename) {
    res.status(400).send('Invalid filename');
    return;
  }
  const resolved = path.resolve(uploadsDir, safeName);
  if (!resolved.startsWith(uploadsDir + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).send('File not found');
    return;
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(resolved);
});

interface ClaimedCodeRecord {
  salt: string;
  hash: string;
}

let claimedTeacherCode: ClaimedCodeRecord | null = null;
const BOOTSTRAPPED_ADMIN_EMAIL = 'monaatallahsalem@gmail.com';

function hashTeacherCode(code: string): ClaimedCodeRecord {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(code, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyTeacherCodeHash(code: string, record: ClaimedCodeRecord): boolean {
  const derived = crypto.scryptSync(code, record.salt, 64);
  const stored = Buffer.from(record.hash, 'hex');
  return derived.length === stored.length && crypto.timingSafeEqual(derived, stored);
}

app.get('/api/auth/teacher-code-status', (_req: Request, res: Response) => {
  const envCode = (process.env.TEACHER_ACCESS_CODE || '').trim();
  res.json({
    configured: Boolean(envCode || claimedTeacherCode),
  });
});

app.post('/api/auth/claim-teacher-code', verifySupabaseToken, (req: AuthenticatedRequest, res: Response) => {
  const envCode = (process.env.TEACHER_ACCESS_CODE || '').trim();
  if (envCode) {
    res.status(409).json({ error: 'كود المعلم مضبوط مسبقاً عبر إعدادات البيئة.' });
    return;
  }
  const isOwner = (req.userEmail || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
  if (claimedTeacherCode && !isOwner) {
    res.status(403).json({ error: 'تم تعيين كود المعلم مسبقاً من قِبل مدير المنصة.' });
    return;
  }
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  if (code.length < 4 || code.length > 64) {
    res.status(400).json({ error: 'يجب أن يتراوح كود المعلم بين 4 و64 حرفاً.' });
    return;
  }
  claimedTeacherCode = hashTeacherCode(code);
  res.json({ ok: true, configured: true });
});

// Teacher Code verification against env var or claimed server hash
app.post('/api/auth/verify-teacher-code', verifySupabaseToken, (req: AuthenticatedRequest, res: Response) => {
  const submitted = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  const envCode = (process.env.TEACHER_ACCESS_CODE || '').trim();
  if (envCode) {
    const a = Buffer.from(submitted);
    const b = Buffer.from(envCode);
    const valid = a.length === b.length && crypto.timingSafeEqual(a, b);
    res.json({ configured: true, valid });
    return;
  }
  if (claimedTeacherCode) {
    const valid = verifyTeacherCodeHash(submitted, claimedTeacherCode);
    res.json({ configured: true, valid });
    return;
  }
  res.json({ configured: false, valid: false });
});

// Global Platform Chatbot with Multimedia Support (Image, Audio, Video, PDF)
app.post('/api/ai/chat', async (req: Request, res: Response) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({ error: 'مفتاح Gemini API غير مُعدّ في الخادم.' });
      return;
    }

    const message = typeof req.body?.message === 'string' ? req.body.message.slice(0, 4000) : '';
    const courseContext = typeof req.body?.courseContext === 'string' ? req.body.courseContext.slice(0, 2000) : '';
    const history = Array.isArray(req.body?.history) ? req.body.history.slice(-8) : [];
    const media = req.body?.media;

    if (!message.trim() && !media?.base64Data) {
      res.status(400).json({ error: 'يرجى كتابة سؤالك أو إرفاق ملف وسائط.' });
      return;
    }

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

    if (media && typeof media.base64Data === 'string' && typeof media.mimeType === 'string') {
      const allowedMediaMime = /^(image|audio|video)\/|application\/pdf/;
      if (!allowedMediaMime.test(media.mimeType)) {
        res.status(400).json({ error: 'نوع الوسائط غير مدعوم في المحادثة الذكية.' });
        return;
      }
      parts.push({
        inlineData: {
          mimeType: media.mimeType,
          data: media.base64Data,
        },
      });
    }

    const historySummary = history
      .map((m: { role?: string; text?: string }) => `${m.role === 'user' ? 'الطالب' : 'المساعد'}: ${String(m.text || '').slice(0, 600)}`)
      .join('\n');

    const promptText = [
      historySummary ? `سجل المحادثة السابق:\n${historySummary}\n` : '',
      courseContext ? `مناهج ومواد المنصة الحالية:\n${courseContext}\n` : '',
      `سؤال الطالب الحالي: ${message || 'يرجى شرح وتحليل الملف المرفق لطلاب المرحلة الإعدادية.'}`,
    ]
      .filter(Boolean)
      .join('\n');

    parts.push({ text: promptText });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        systemInstruction:
          'أنت المساعد الذكي لمنصة «ذاكر صح» التعليمية المخصصة لطلاب المرحلة الإعدادية (الصف الأول الإعدادي، الصف الثاني الإعدادي، والصف الثالث الإعدادي). أجب بلغة عربية مبسطة ومشجعة ومنظمة، وساعد الطلاب في فهم الدروس والمواد الدراسية، الإجابة عن استفساراتهم، وتحليل الصور أو الصوتيات أو الفيديوهات أو ملفات PDF المرفقة.',
      },
    });

    res.json({ reply: response.text || 'عذراً، لم أتمكن من صياغة إجابة واضحة.' });
  } catch (err) {
    console.error('AI chat error:', err);
    res.status(500).json({ error: 'تعذر التواصل مع المساعد الذكي حالياً.' });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Zaker Sah server listening on http://localhost:${PORT}`);
  });
}

startServer();
