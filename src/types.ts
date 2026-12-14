export type UserRole = 'learner' | 'teacher';
export type GradeLevel = '1' | '2' | '3';

export type BackgroundStyle = 'neural-waves' | 'geometric-orbs' | 'prism-grid' | 'calm-aurora';
export type AccentTheme = 'teal-sapphire' | 'emerald-slate' | 'amber-indigo' | 'azure-gold';

export interface HomepageSlide {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  imageUrl: string;
  ctaText: string;
}

export interface PlatformConfig {
  brandName: string;
  heroTagline: string;
  backgroundStyle: BackgroundStyle;
  accentTheme: AccentTheme;
  slides: HomepageSlide[];
  updatedAt?: unknown;
}

export interface CourseVideo {
  id: string;
  title: string;
  description: string;
  url: string;
  durationLabel: string;
  keyPoints: string[];
}

export interface CoursePdf {
  id: string;
  lessonNumber: string;
  title: string;
  summary: string;
  fileUrl: string;
  contentText: string;
}

export interface QuizQuestion {
  id: string;
  videoId?: string;
  question: string;
  options: string[];
  correctIndex: number;
}

export interface Course {
  id: string;
  gradeLevel: GradeLevel;
  title: string;
  subjectName: string;
  shortDesc: string;
  fullDetails: string;
  imageUrl: string;
  animationStyle: string;
  accentColor: string;
  order: number;
  isPublished: boolean;
  videos: CourseVideo[];
  pdfs: CoursePdf[];
  quiz: QuizQuestion[];
  updatedAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  grade: GradeLevel | 'all';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  overallPercent: number;
  completedVideosCount: number;
  passedQuizzesCount: number;
  isPublic: boolean;
  updatedAt?: unknown;
}

export interface VideoQuizResult {
  score: number;
  passed: boolean;
  answers: Record<string, number>;
}

export interface Enrollment {
  userId: string;
  courseId: string;
  watchedVideoIds: string[];
  progressPercent: number;
  quizScore: number;
  quizPassed: boolean;
  videoQuizResults?: Record<string, VideoQuizResult>;
  updatedAt?: unknown;
}

export interface Inquiry {
  id?: string;
  userId: string;
  senderName: string;
  gradeLevel: GradeLevel | 'all';
  category: 'teacher' | 'support';
  courseId: string;
  subject: string;
  message: string;
  reply: string;
  status: 'open' | 'replied';
  createdAt?: unknown;
  updatedAt?: unknown;
}
