import React, { useState } from 'react';
import {
  PlayCircle,
  CheckCircle2,
  ArrowLeft,
  Loader2,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { GRADE_LABELS } from '../data/defaultPlatform';
import { Course, Enrollment, GradeLevel, Inquiry, UserProfile } from '../types';
import { SupportBar } from './SupportBar';

interface CoursesPageProps {
  userProfile: UserProfile | null;
  isTeacher: boolean;
  activeGrade: GradeLevel;
  onTeacherChangeGrade: (grade: GradeLevel) => void;
  courses: Course[];
  enrollments: Record<string, Enrollment>;
  overallPercent: number;
  totalWatchedVideos: number;
  totalVideosCount: number;
  isLoading?: boolean;
  loadError?: string;
  onRetryLoad?: () => void;
  onSelectCourse: (courseId: string) => void;
  myInquiries: Inquiry[];
  onInquirySent: () => void;
}

export const CoursesPage: React.FC<CoursesPageProps> = ({
  userProfile,
  isTeacher,
  activeGrade,
  onTeacherChangeGrade,
  courses,
  enrollments,
  overallPercent,
  totalWatchedVideos,
  totalVideosCount,
  isLoading = false,
  loadError = '',
  onRetryLoad,
  onSelectCourse,
  myInquiries,
  onInquirySent,
}) => {
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});
  const gradeTitle = GRADE_LABELS[activeGrade];

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-10">
      {/* Dedicated Grade Header Banner */}
      <section className="bg-white/90 backdrop-blur-sm border border-slate-200/80 rounded-2xl p-6 sm:p-8 shadow-xs space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-500">
              ذاكر صح · {gradeTitle} · {userProfile?.displayName || 'طالب'}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
              ذاكر صح — {gradeTitle}
            </h1>
            <p className="text-sm sm:text-base text-slate-600 max-w-2xl">
              هذه الصفحة مخصصة ومنفصلة بالكامل لطلاب {gradeTitle}. بعد الانتهاء من كل فيديو شرح يُفتح لك اختباره مباشرة مع توضيح الإجابات الخاطئة.
            </p>
          </div>

          <div className="min-w-[240px] bg-slate-50 border border-slate-200/80 rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>إجمالي الإنجاز في {gradeTitle}</span>
              <span className="font-mono text-teal-700 tabular-nums">{overallPercent}%</span>
            </div>
            <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-teal-600 rounded-full transition-all duration-500"
                style={{ width: `${overallPercent}%` }}
              />
            </div>
            <p className="text-xs text-slate-500 tabular-nums">
              أكملت {totalWatchedVideos} من أصل {totalVideosCount} فيديو تعليمي
            </p>
          </div>
        </div>

        {/* Teacher-only Grade Switcher so Teacher can inspect each separated grade page */}
        {isTeacher && (
          <div className="pt-4 border-t border-slate-200/70 flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold text-blue-800">
              معاينة صفحات الصفوف للمعلم (منفصلة للطلاب):
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {(['1', '2', '3'] as GradeLevel[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => onTeacherChangeGrade(g)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    activeGrade === g
                      ? 'bg-blue-700 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {GRADE_LABELS[g]}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Loading & Error states */}
      {isLoading && (
        <section className="bg-white/90 border border-slate-200 rounded-2xl p-8 flex items-center justify-center gap-3 text-slate-600 text-sm font-semibold">
          <Loader2 className="w-5 h-5 animate-spin text-teal-600" />
          <span>جاري تحميل المواد وتقدمك الدراسي من قاعدة البيانات...</span>
        </section>
      )}

      {!isLoading && loadError && courses.length === 0 && (
        <section className="bg-red-50 border border-red-200 rounded-2xl p-8 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-red-600 mx-auto" />
          <p className="text-sm font-semibold text-red-900">{loadError}</p>
          {onRetryLoad && (
            <button
              type="button"
              onClick={onRetryLoad}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>إعادة التحميل</span>
            </button>
          )}
        </section>
      )}

      {/* Grade Courses Grid */}
      {!isLoading && courses.length === 0 && !loadError ? (
        <section className="bg-white/90 border border-slate-200 rounded-2xl p-10 text-center text-slate-600">
          لا توجد مواد منشورة حالياً في {gradeTitle}. يمكن للمعلم إضافتها من صفحة المعلم.
        </section>
      ) : (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {courses.map((course, idx) => {
            const enrollment = enrollments[course.id];
            const totalVids = course.videos.length;
            const watchedCount = enrollment?.watchedVideoIds?.length || 0;
            const passedVideoQuizzes = enrollment?.videoQuizResults
              ? Object.values(enrollment.videoQuizResults).filter((r) => r.passed).length
              : 0;
            const percent =
              totalVids > 0
                ? Math.min(100, Math.round((watchedCount / totalVids) * 100))
                : enrollment?.progressPercent || 0;

            return (
              <article
                key={course.id}
                onClick={() => onSelectCourse(course.id)}
                className="group bg-white/90 backdrop-blur-sm border border-slate-200/80 rounded-2xl overflow-hidden hover:border-teal-500/60 transition-all cursor-pointer flex flex-col"
              >
                <div className="grid grid-cols-1 sm:grid-cols-12 items-stretch flex-1">
                  {/* Animated Visual Representing Subject */}
                  <div className="sm:col-span-5 relative min-h-[200px] bg-slate-100 overflow-hidden">
                    {!imgErrors[course.id] && course.imageUrl ? (
                      <img
                        src={course.imageUrl}
                        alt={course.title}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setImgErrors((prev) => ({ ...prev, [course.id]: true }))
                        }
                        className="w-full h-full object-cover animate-card-visual group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div
                        className="w-full h-full flex items-center justify-center p-4 text-white font-display font-bold text-xl"
                        style={{ backgroundColor: course.accentColor || '#0D9488' }}
                      >
                        {course.subjectName}
                      </div>
                    )}
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 pointer-events-none bg-gradient-to-t from-slate-900/45 via-transparent to-transparent"
                    />
                    <div className="absolute bottom-3 right-3 text-white text-xs font-semibold tracking-wide">
                      {course.subjectName}
                    </div>
                  </div>

                  {/* Course Text Details & Progress */}
                  <div className="sm:col-span-7 p-6 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span>0{idx + 1}. {course.subjectName}</span>
                        <span className="tabular-nums">
                          {course.videos.length} فيديو · {course.pdfs.length} ملف PDF
                        </span>
                      </div>

                      <h2 className="font-display text-xl font-bold text-slate-900 group-hover:text-teal-700 transition-colors">
                        {course.title}
                      </h2>

                      <p className="text-sm text-slate-600 leading-relaxed">
                        {course.shortDesc}
                      </p>
                      <p className="text-xs text-slate-500 leading-relaxed line-clamp-2">
                        {course.fullDetails}
                      </p>
                    </div>

                    <div className="space-y-3 pt-2 border-t border-slate-100">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span className="text-slate-600">نسبة اجتياز المادة</span>
                          <span className="font-mono text-teal-700 tabular-nums">{percent}%</span>
                        </div>
                        <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-teal-600 rounded-full transition-all duration-500"
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs text-slate-600">
                          {enrollment?.quizPassed ? (
                            <>
                              <CheckCircle2 className="w-4 h-4 text-teal-600" />
                              <span className="text-teal-700 font-semibold">
                                اجتزت جميع اختبارات الدروس
                              </span>
                            </>
                          ) : (
                            <>
                              <PlayCircle className="w-4 h-4 text-slate-400" />
                              <span>
                                {watchedCount}/{totalVids} فيديوهات · {passedVideoQuizzes}/{totalVids} اختبارات
                              </span>
                            </>
                          )}
                        </span>

                        <span className="inline-flex items-center gap-1 text-sm font-semibold text-teal-700 group-hover:translate-x-[-2px] transition-transform whitespace-nowrap">
                          <span>دخول المادة</span>
                          <ArrowLeft className="w-4 h-4" />
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      )}

      <SupportBar
        userProfile={userProfile}
        courses={courses}
        myInquiries={myInquiries}
        onInquirySent={onInquirySent}
      />
    </main>
  );
};
