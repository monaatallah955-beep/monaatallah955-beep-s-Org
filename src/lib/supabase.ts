import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type {
  Course,
  Enrollment,
  GradeLevel,
  Inquiry,
  LeaderboardEntry,
  PlatformConfig,
  UserProfile,
  VideoQuizResult,
} from '../types';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'monaatallahsalem@gmail.com';

const rawUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const rawKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();

export const isSupabaseConfigured = Boolean(
  rawUrl &&
    rawKey &&
    rawUrl.startsWith('https://') &&
    !rawUrl.includes('MY_SUPABASE_URL') &&
    !rawKey.includes('MY_SUPABASE_PUBLISHABLE_KEY')
);

export const supabase: SupabaseClient = createClient(
  rawUrl || 'https://placeholder.supabase.co',
  rawKey || 'placeholder-key',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);

export function assertSupabaseConfigured(): void {
  if (!isSupabaseConfigured) {
    throw new Error(
      'بيانات الاتصال بقاعدة بيانات Supabase غير مضبوطة في متغيرات البيئة (VITE_SUPABASE_URL و VITE_SUPABASE_PUBLISHABLE_KEY).'
    );
  }
}

export function formatSupabaseError(
  error: unknown,
  fallback = 'حدث خطأ أثناء الاتصال بقاعدة البيانات.'
): string {
  if (!error) return fallback;
  const msg =
    typeof error === 'object' && error !== null && 'message' in error
      ? String((error as { message: unknown }).message)
      : error instanceof Error
      ? error.message
      : String(error);

  const lower = msg.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
  }
  if (lower.includes('email not confirmed')) {
    return 'يرجى تأكيد بريدك الإلكتروني أولاً عبر رابط التفعيل المرسل إليك.';
  }
  if (lower.includes('user already registered')) {
    return 'هذا البريد الإلكتروني مسجل مسبقاً. يرجى التبديل إلى تسجيل الدخول.';
  }
  if (lower.includes('password should be at least')) {
    return 'يجب أن تتكون كلمة المرور من 6 أحرف على الأقل.';
  }
  if (lower.includes('provider is not enabled')) {
    return 'تسجيل الدخول عبر جوجل غير مفعّل بعد في لوحة تحكم Supabase (Authentication -> Providers -> Google). يمكنك الدخول بالبريد الإلكتروني وكلمة المرور.';
  }
  if (lower.includes('relation') && lower.includes('does not exist')) {
    return 'جداول قاعدة البيانات غير منشأة بعد في Supabase. يرجى تشغيل كود SQL المرفق في محرر SQL بلوحة تحكم Supabase.';
  }
  if (lower.includes('could not find the table') || lower.includes('schema cache')) {
    return 'لم يتم العثور على الجداول المطلوبة في Supabase. يرجى تنفيذ كود SQL لإنشاء الجداول وتفعيل سياسات الحماية (RLS).';
  }
  if (lower.includes('row-level security') || lower.includes('permission denied')) {
    return 'ليست لديك صلاحية لتنفيذ هذه العملية حسب سياسات الحماية (RLS).';
  }
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'تعذر الاتصال بخادم Supabase. تحقق من اتصال الإنترنت أو إعدادات الرابط.';
  }
  return msg || fallback;
}

// Row mappers between Supabase PostgreSQL snake_case schema and TypeScript models

export interface DbPlatformConfigRow {
  id: string;
  brand_name: string;
  hero_tagline: string;
  background_style: PlatformConfig['backgroundStyle'];
  accent_theme: PlatformConfig['accentTheme'];
  slides: PlatformConfig['slides'];
  updated_at?: string;
}

export function mapPlatformConfigRow(row: DbPlatformConfigRow): PlatformConfig {
  return {
    brandName: row.brand_name,
    heroTagline: row.hero_tagline,
    backgroundStyle: row.background_style,
    accentTheme: row.accent_theme,
    slides: Array.isArray(row.slides) ? row.slides : [],
    updatedAt: row.updated_at,
  };
}

export interface DbCourseRow {
  id: string;
  grade_level: GradeLevel;
  title: string;
  subject_name: string;
  short_desc: string;
  full_details: string;
  image_url: string;
  animation_style: string;
  accent_color: string;
  sort_order: number;
  is_published: boolean;
  videos: Course['videos'];
  pdfs: Course['pdfs'];
  quiz: Course['quiz'];
  updated_at?: string;
}

export function mapCourseRow(row: DbCourseRow): Course {
  return {
    id: row.id,
    gradeLevel: row.grade_level,
    title: row.title,
    subjectName: row.subject_name,
    shortDesc: row.short_desc,
    fullDetails: row.full_details,
    imageUrl: row.image_url,
    animationStyle: row.animation_style || 'float',
    accentColor: row.accent_color || '#0D9488',
    order: Number(row.sort_order ?? 1),
    isPublished: Boolean(row.is_published),
    videos: Array.isArray(row.videos) ? row.videos : [],
    pdfs: Array.isArray(row.pdfs) ? row.pdfs : [],
    quiz: Array.isArray(row.quiz) ? row.quiz : [],
    updatedAt: row.updated_at,
  };
}

export function mapCourseToRow(course: Course): Omit<DbCourseRow, 'updated_at'> {
  return {
    id: course.id,
    grade_level: course.gradeLevel,
    title: course.title.slice(0, 140) || 'مادة جديدة',
    subject_name: course.subjectName.slice(0, 80) || 'مادة دراسية',
    short_desc: course.shortDesc.slice(0, 400) || 'وصف مختصر للمادة',
    full_details: course.fullDetails.slice(0, 2000) || 'تفاصيل المنهج والدروس',
    image_url:
      course.imageUrl.slice(0, 500) ||
      '/src/assets/images/course_claude_visual_1797086788708.jpg',
    animation_style: course.animationStyle || 'float',
    accent_color: course.accentColor || '#0D9488',
    sort_order: Number(course.order || 1),
    is_published: course.isPublished ?? true,
    videos: (course.videos || []).slice(0, 30),
    pdfs: (course.pdfs || []).slice(0, 30),
    quiz: (course.quiz || []).slice(0, 100),
  };
}

export interface DbProfileRow {
  id: string;
  display_name: string;
  email: string;
  role: UserProfile['role'];
  grade: UserProfile['grade'];
  created_at?: string;
  updated_at?: string;
}

export function mapProfileRow(row: DbProfileRow): UserProfile {
  return {
    uid: row.id,
    displayName: row.display_name,
    email: row.email,
    role: row.role,
    grade: row.grade,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export interface DbEnrollmentRow {
  user_id: string;
  course_id: string;
  watched_video_ids: string[];
  progress_percent: number;
  quiz_score: number;
  quiz_passed: boolean;
  video_quiz_results?: Record<string, VideoQuizResult>;
  updated_at?: string;
}

export function mapEnrollmentRow(row: DbEnrollmentRow): Enrollment {
  return {
    userId: row.user_id,
    courseId: row.course_id,
    watchedVideoIds: Array.isArray(row.watched_video_ids) ? row.watched_video_ids : [],
    progressPercent: Number(row.progress_percent ?? 0),
    quizScore: Number(row.quiz_score ?? 0),
    quizPassed: Boolean(row.quiz_passed),
    videoQuizResults:
      row.video_quiz_results && typeof row.video_quiz_results === 'object'
        ? row.video_quiz_results
        : {},
    updatedAt: row.updated_at,
  };
}

export interface DbLeaderboardRow {
  user_id: string;
  display_name: string;
  overall_percent: number;
  completed_videos_count: number;
  passed_quizzes_count: number;
  is_public: boolean;
  updated_at?: string;
}

export function mapLeaderboardRow(row: DbLeaderboardRow): LeaderboardEntry {
  return {
    uid: row.user_id,
    displayName: row.display_name,
    overallPercent: Number(row.overall_percent ?? 0),
    completedVideosCount: Number(row.completed_videos_count ?? 0),
    passedQuizzesCount: Number(row.passed_quizzes_count ?? 0),
    isPublic: Boolean(row.is_public),
    updatedAt: row.updated_at,
  };
}

export interface DbInquiryRow {
  id: string;
  user_id: string;
  sender_name: string;
  grade_level: Inquiry['gradeLevel'];
  category: Inquiry['category'];
  course_id: string;
  subject: string;
  message: string;
  reply: string;
  status: Inquiry['status'];
  created_at?: string;
  updated_at?: string;
}

export function mapInquiryRow(row: DbInquiryRow): Inquiry {
  return {
    id: row.id,
    userId: row.user_id,
    senderName: row.sender_name,
    gradeLevel: row.grade_level,
    category: row.category,
    courseId: row.course_id,
    subject: row.subject,
    message: row.message,
    reply: row.reply || '',
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
