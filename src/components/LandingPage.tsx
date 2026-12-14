import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, ChevronLeft, ChevronRight, Play, Pause } from 'lucide-react';
import { GRADE_LABELS } from '../data/defaultPlatform';
import { Course, GradeLevel, PlatformConfig } from '../types';

interface LandingPageProps {
  config: PlatformConfig;
  courses: Course[];
  onGoToLogin: () => void;
  onGoToCourses: () => void;
  isSignedIn: boolean;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  config,
  courses,
  onGoToLogin,
  onGoToCourses,
  isSignedIn,
}) => {
  const slides = config.slides.length > 0 ? config.slides : [];
  const [activeIndex, setActiveIndex] = useState(0);
  const [autoPlay, setAutoPlay] = useState(true);
  const [previewGrade, setPreviewGrade] = useState<GradeLevel>('1');
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!autoPlay || slides.length <= 1) return;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [autoPlay, slides.length]);

  const currentSlide = slides[activeIndex] || slides[0];
  const gradeCourses = courses.filter((c) => c.gradeLevel === previewGrade);

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % slides.length);
  };

  const handlePrev = () => {
    setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-16">
      {/* 5-Slide Interactive Hero Showcase */}
      <section className="bg-white/80 backdrop-blur-sm border border-slate-200/80 rounded-2xl overflow-hidden shadow-sm">
        {currentSlide && (
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch min-h-[460px]">
            {/* Text & Action Column */}
            <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                  <span>{config.brandName}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    الشريحة {activeIndex + 1} من {slides.length}
                  </span>
                </div>

                <AnimatePresence mode="wait">
                  <motion.div
                    key={currentSlide.id + activeIndex}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -12 }}
                    transition={{ duration: 0.3 }}
                    className="space-y-4"
                  >
                    <p className="text-sm font-semibold text-teal-700">
                      {currentSlide.subtitle}
                    </p>
                    <h1 className="font-display text-3xl sm:text-4xl font-extrabold text-slate-900 leading-tight text-balance">
                      {currentSlide.title}
                    </h1>
                    <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                      {currentSlide.description}
                    </p>
                  </motion.div>
                </AnimatePresence>
              </div>

              <div className="space-y-5 pt-4 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={isSignedIn ? onGoToCourses : onGoToLogin}
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm sm:text-base transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>{isSignedIn ? 'الانتقال إلى صفحة ذاكر صح' : 'تسجيل الدخول'}</span>
                    <ArrowLeft className="w-4 h-4" />
                  </button>

                  {!isSignedIn && (
                    <span className="text-xs text-slate-500">
                      اختر صفتك (متعلم للصف 1 / 2 / 3 إعدادي أو معلم) عبر جوجل أو البريد الإلكتروني
                    </span>
                  )}
                </div>

                {/* Slide Controls & 5 Indicators */}
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    {slides.map((s, idx) => (
                      <button
                        key={s.id + idx}
                        type="button"
                        aria-label={`الانتقال إلى الشريحة ${idx + 1}`}
                        onClick={() => setActiveIndex(idx)}
                        className={`h-2.5 rounded-full transition-all cursor-pointer ${
                          idx === activeIndex
                            ? 'w-8 bg-teal-600'
                            : 'w-2.5 bg-slate-200 hover:bg-slate-300'
                        }`}
                      />
                    ))}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label={autoPlay ? 'إيقاف العرض التلقائي' : 'تشغيل العرض التلقائي'}
                      onClick={() => setAutoPlay((p) => !p)}
                      className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 cursor-pointer"
                    >
                      {autoPlay ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      aria-label="الشريحة السابقة"
                      onClick={handlePrev}
                      className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="الشريحة التالية"
                      onClick={handleNext}
                      className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Visual Column */}
            <div className="lg:col-span-6 relative min-h-[300px] lg:min-h-full bg-slate-100 overflow-hidden">
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentSlide.imageUrl + activeIndex}
                  initial={{ opacity: 0, scale: 1.03 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.45 }}
                  className="w-full h-full"
                >
                  {!imgErrors[currentSlide.id] && currentSlide.imageUrl ? (
                    <img
                      src={currentSlide.imageUrl}
                      alt={currentSlide.title}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setImgErrors((prev) => ({ ...prev, [currentSlide.id]: true }))
                      }
                      className="w-full h-full object-cover min-h-[300px] lg:h-full"
                    />
                  ) : (
                    <div className="w-full h-full min-h-[300px] bg-gradient-to-br from-teal-700 via-slate-800 to-blue-800 flex items-center justify-center p-8 text-center">
                      <p className="font-display text-2xl font-bold text-white">
                        {currentSlide.title}
                      </p>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
              <div className="absolute inset-0 bg-gradient-to-t from-slate-900/60 via-transparent to-transparent pointer-events-none" />
              <div className="absolute bottom-5 right-5 left-5 text-white pointer-events-none">
                <p className="text-xs sm:text-sm font-medium text-white/90">
                  {config.heroTagline}
                </p>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Preparatory Stage Grades Overview */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
              مناهج المرحلة الإعدادية في ذاكر صح
            </h2>
            <p className="text-slate-600 text-sm sm:text-base">
              صفحة مستقلة ومنفصلة لكل صف دراسي تشمل فيديوهات الشرح، ملفات PDF، والاختبارات التفاعلية
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 bg-white/85 border border-slate-200 rounded-xl p-1">
            {(['1', '2', '3'] as GradeLevel[]).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setPreviewGrade(g)}
                className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  previewGrade === g
                    ? 'bg-teal-600 text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                {GRADE_LABELS[g]}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {gradeCourses.map((course, idx) => (
            <div
              key={course.id}
              onClick={isSignedIn ? onGoToCourses : onGoToLogin}
              className="group bg-white/85 backdrop-blur-sm border border-slate-200/80 rounded-xl overflow-hidden hover:border-teal-500/50 transition-all cursor-pointer flex flex-col"
            >
              <div className="aspect-[4/3] bg-slate-100 overflow-hidden relative">
                {!imgErrors[course.id] && course.imageUrl ? (
                  <img
                    src={course.imageUrl}
                    alt={course.title}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setImgErrors((prev) => ({ ...prev, [course.id]: true }))
                    }
                    className="w-full h-full object-cover animate-card-visual group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-slate-800 to-teal-800 flex items-center justify-center text-white font-display font-bold text-xl">
                    {course.subjectName}
                  </div>
                )}
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-2">
                  <div className="text-xs text-slate-500">
                    <span>0{idx + 1}. {course.subjectName}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{course.videos.length} دروس فيديو</span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    {course.title}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed line-clamp-2">
                    {course.shortDesc}
                  </p>
                </div>
                <span className="text-xs font-semibold text-teal-700 group-hover:underline">
                  {isSignedIn ? 'دخول المادة' : 'سجّل دخولك للدراسة'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
};
