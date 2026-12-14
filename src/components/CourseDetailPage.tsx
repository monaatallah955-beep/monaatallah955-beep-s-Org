import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileText,
  Loader2,
  Lock,
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { formatSupabaseError, supabase } from '../lib/supabase';
import { GRADE_LABELS } from '../data/defaultPlatform';
import {
  Course,
  CoursePdf,
  Enrollment,
  Inquiry,
  UserProfile,
  VideoQuizResult,
} from '../types';
import { BalloonCelebration } from './BalloonCelebration';
import { SupportBar } from './SupportBar';

interface CourseDetailPageProps {
  userProfile: UserProfile | null;
  course: Course;
  allCourses: Course[];
  enrollment?: Enrollment;
  myInquiries: Inquiry[];
  onBack: () => void;
  onProgressUpdated: () => void;
  onInquirySent: () => void;
}

type BottomTab = 'quiz' | 'pdf';

function getYoutubeEmbedUrl(url: string): string | null {
  const ytMatch = url.match(
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{6,})/
  );
  return ytMatch ? `https://www.youtube.com/embed/${ytMatch[1]}` : null;
}

export const CourseDetailPage: React.FC<CourseDetailPageProps> = ({
  userProfile,
  course,
  allCourses,
  enrollment,
  myInquiries,
  onBack,
  onProgressUpdated,
  onInquirySent,
}) => {
  const [activeVideoIndex, setActiveVideoIndex] = useState(0);
  const [activeTab, setActiveTab] = useState<BottomTab>('quiz');
  const [watchedIds, setWatchedIds] = useState<string[]>(
    enrollment?.watchedVideoIds || []
  );

  // Built-in lesson player state (used when video url is builtin://)
  const [lessonPlaying, setLessonPlaying] = useState(false);
  const [lessonProgress, setLessonProgress] = useState(0);
  const [speechEnabled, setSpeechEnabled] = useState(false);
  const htmlVideoRef = useRef<HTMLVideoElement | null>(null);

  // Per-video Quiz state
  const [videoQuizResults, setVideoQuizResults] = useState<Record<string, VideoQuizResult>>(
    enrollment?.videoQuizResults || {}
  );
  const [answersByVideo, setAnswersByVideo] = useState<Record<string, Record<string, number>>>({});
  const [submittedInView, setSubmittedInView] = useState<Record<string, boolean>>({});
  const [showBalloons, setShowBalloons] = useState(false);
  const [savingProgress, setSavingProgress] = useState(false);
  const [submittingQuiz, setSubmittingQuiz] = useState(false);
  const [actionError, setActionError] = useState('');

  // PDF reader state
  const [selectedPdf, setSelectedPdf] = useState<CoursePdf | null>(
    course.pdfs[0] || null
  );

  useEffect(() => {
    setWatchedIds(enrollment?.watchedVideoIds || []);
    if (enrollment?.videoQuizResults) {
      setVideoQuizResults(enrollment.videoQuizResults);
    } else {
      setVideoQuizResults({});
    }
  }, [enrollment, course.id]);

  useEffect(() => {
    setActiveVideoIndex(0);
    setSelectedPdf(course.pdfs[0] || null);
    setAnswersByVideo({});
    setSubmittedInView({});
  }, [course.id]);

  useEffect(() => {
    setLessonPlaying(false);
    setLessonProgress(0);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, [activeVideoIndex, course.id]);

  const currentVideo = course.videos[activeVideoIndex] || course.videos[0];
  const currentVideoId = currentVideo?.id || '';

  // Questions specific to the active video
  const currentVideoQuestions = useMemo(() => {
    if (!currentVideo) return [];
    const direct = course.quiz.filter((q) => q.videoId === currentVideo.id);
    if (direct.length > 0) return direct;
    const unlinked = course.quiz.filter((q) => !q.videoId);
    if (unlinked.length > 0 && course.videos.length > 0) {
      return unlinked.filter((_, idx) => idx % course.videos.length === activeVideoIndex);
    }
    return [];
  }, [course.quiz, course.videos.length, currentVideo, activeVideoIndex]);

  const isCurrentVideoWatched = Boolean(currentVideo && watchedIds.includes(currentVideo.id));

  const courseProgressPercent =
    course.videos.length > 0
      ? Math.min(100, Math.round((watchedIds.length / course.videos.length) * 100))
      : 100;

  const savedVideoResult = currentVideoId ? videoQuizResults[currentVideoId] : undefined;
  const currentAnswers =
    answersByVideo[currentVideoId] ??
    (savedVideoResult ? savedVideoResult.answers : {});
  const isQuizSubmitted =
    Boolean(submittedInView[currentVideoId]) || Boolean(savedVideoResult);

  // Wrong answers analysis for the current video quiz
  const quizAnalysis = useMemo(() => {
    if (!isQuizSubmitted || currentVideoQuestions.length === 0) return null;
    let correctCount = 0;
    const wrongItems: Array<{
      id: string;
      question: string;
      selectedText: string;
      correctText: string;
    }> = [];

    currentVideoQuestions.forEach((q) => {
      const selectedIdx = currentAnswers[q.id];
      if (selectedIdx === q.correctIndex) {
        correctCount += 1;
      } else {
        wrongItems.push({
          id: q.id,
          question: q.question,
          selectedText:
            typeof selectedIdx === 'number' && q.options[selectedIdx] !== undefined
              ? q.options[selectedIdx]
              : 'لم يتم اختيار إجابة',
          correctText: q.options[q.correctIndex] || '',
        });
      }
    });

    const score = Math.round((correctCount / currentVideoQuestions.length) * 100);
    const passed = score >= 60;
    return {
      score,
      passed,
      correctCount,
      totalCount: currentVideoQuestions.length,
      wrongItems,
    };
  }, [isQuizSubmitted, currentVideoQuestions, currentAnswers]);

  // Save video watch progress to Supabase and unlock its quiz
  const markVideoCompleted = async (videoId: string) => {
    if (!videoId) return;
    setActiveTab('quiz');
    if (watchedIds.includes(videoId)) return;

    const updatedWatched = [...watchedIds, videoId];
    setWatchedIds(updatedWatched);
    const nextPercent =
      course.videos.length > 0
        ? Math.min(100, Math.round((updatedWatched.length / course.videos.length) * 100))
        : 100;

    setSavingProgress(true);
    setActionError('');
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        throw new Error('يرجى تسجيل الدخول لحفظ تقدمك الدراسي.');
      }

      const { error } = await supabase.from('enrollments').upsert(
        {
          user_id: user.id,
          course_id: course.id,
          watched_video_ids: updatedWatched,
          progress_percent: nextPercent,
          quiz_score: enrollment?.quizScore || 0,
          quiz_passed: enrollment?.quizPassed || false,
          video_quiz_results: videoQuizResults,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,course_id' }
      );

      if (error) throw error;
      onProgressUpdated();
    } catch (err) {
      setActionError(
        formatSupabaseError(err, 'تعذر حفظ تقدم مشاهدة الفيديو في قاعدة البيانات.')
      );
    } finally {
      setSavingProgress(false);
    }
  };

  // Built-in lesson playback timer
  useEffect(() => {
    if (!lessonPlaying || !currentVideo) return;
    const interval = setInterval(() => {
      setLessonProgress((prev) => {
        if (prev >= 100) {
          setLessonPlaying(false);
          markVideoCompleted(currentVideo.id);
          return 100;
        }
        return prev + 4;
      });
    }, 350);
    return () => clearInterval(interval);
  }, [lessonPlaying, currentVideo?.id]);

  const toggleSpeechNarration = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window) || !currentVideo) {
      return;
    }
    if (speechEnabled) {
      window.speechSynthesis.cancel();
      setSpeechEnabled(false);
      return;
    }
    window.speechSynthesis.cancel();
    const narrationText = `${currentVideo.title}. ${currentVideo.description}. ${currentVideo.keyPoints.join('. ')}`;
    const utterance = new SpeechSynthesisUtterance(narrationText);
    utterance.lang = 'ar-SA';
    utterance.rate = 0.95;
    utterance.onend = () => setSpeechEnabled(false);
    window.speechSynthesis.speak(utterance);
    setSpeechEnabled(true);
  };

  // Per-video Quiz Submission Handler
  const handleSubmitVideoQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentVideo || !isCurrentVideoWatched || currentVideoQuestions.length === 0) {
      return;
    }

    const submittedAnswers = answersByVideo[currentVideo.id] || {};
    let correctCount = 0;
    currentVideoQuestions.forEach((q) => {
      if (submittedAnswers[q.id] === q.correctIndex) {
        correctCount += 1;
      }
    });
    const score = Math.round((correctCount / currentVideoQuestions.length) * 100);
    const passed = score >= 60;

    const nextResults: Record<string, VideoQuizResult> = {
      ...videoQuizResults,
      [currentVideo.id]: {
        score,
        passed,
        answers: submittedAnswers,
      },
    };
    setVideoQuizResults(nextResults);
    setSubmittedInView((prev) => ({ ...prev, [currentVideo.id]: true }));

    if (passed) {
      setShowBalloons(true);
      setTimeout(() => setShowBalloons(false), 6000);
    }

    // Compute overall course quiz summary
    const videosWithQuizzes = course.videos.filter((v) =>
      course.quiz.some((q) => q.videoId === v.id)
    );
    const targetVideos = videosWithQuizzes.length > 0 ? videosWithQuizzes : [currentVideo];
    const allPassed = targetVideos.every((v) => nextResults[v.id]?.passed);
    const totalScoreSum = targetVideos.reduce(
      (sum, v) => sum + (nextResults[v.id]?.score || 0),
      0
    );
    const avgScore = Math.round(totalScoreSum / targetVideos.length);

    setSubmittingQuiz(true);
    setActionError('');
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        throw new Error('يرجى تسجيل الدخول لحفظ نتيجة الاختبار.');
      }

      const { error } = await supabase.from('enrollments').upsert(
        {
          user_id: user.id,
          course_id: course.id,
          watched_video_ids: watchedIds,
          progress_percent: courseProgressPercent,
          quiz_score: avgScore,
          quiz_passed: allPassed,
          video_quiz_results: nextResults,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,course_id' }
      );

      if (error) throw error;
      onProgressUpdated();
    } catch (err) {
      setActionError(
        formatSupabaseError(err, 'تعذر حفظ نتيجة الاختبار في قاعدة البيانات.')
      );
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const handleRetryVideoQuiz = () => {
    if (!currentVideoId) return;
    setAnswersByVideo((prev) => ({ ...prev, [currentVideoId]: {} }));
    setSubmittedInView((prev) => ({ ...prev, [currentVideoId]: false }));
    setVideoQuizResults((prev) => {
      const next = { ...prev };
      delete next[currentVideoId];
      return next;
    });
  };

  // PDF Download Handler
  const handleDownloadPdf = (pdf: CoursePdf) => {
    if (pdf.fileUrl && !pdf.fileUrl.startsWith('generated://')) {
      const a = document.createElement('a');
      a.href = pdf.fileUrl;
      a.download = `${pdf.lessonNumber}-${pdf.title}.pdf`;
      a.click();
      return;
    }

    const content = `
<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8" />
<title>${pdf.lessonNumber} - ${pdf.title}</title>
<style>
  body { font-family: 'Tajawal', Arial, sans-serif; padding: 40px; line-height: 1.8; color: #0f172a; }
  h1 { color: #0d9488; border-bottom: 2px solid #e2e8f0; padding-bottom: 12px; }
  .meta { color: #64748b; font-size: 14px; margin-bottom: 24px; }
  pre { white-space: pre-wrap; font-family: inherit; font-size: 16px; }
</style>
</head>
<body>
  <h1>${pdf.lessonNumber}: ${pdf.title}</h1>
  <div class="meta">منصة ذاكر صح للمرحلة الإعدادية · ${GRADE_LABELS[course.gradeLevel]} · ${course.title}</div>
  <pre>${pdf.contentText}</pre>
</body>
</html>`;
    const blob = new Blob([content], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${course.id}-${pdf.id}.html`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const renderVideoStage = () => {
    if (!currentVideo) {
      return (
        <div className="aspect-video bg-slate-900 rounded-xl flex items-center justify-center text-white">
          لا توجد فيديوهات مضافة في هذه المادة بعد.
        </div>
      );
    }

    const ytEmbed = getYoutubeEmbedUrl(currentVideo.url);
    if (ytEmbed) {
      return (
        <div className="space-y-3">
          <div className="aspect-video rounded-xl overflow-hidden bg-slate-900">
            <iframe
              src={ytEmbed}
              title={currentVideo.title}
              className="w-full h-full"
              allowFullScreen
            />
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-xs text-slate-600">
              بعد إنهاء الاستماع للفيديو اضغط لفتح اختباره التفاعلي مباشرة بالأسفل
            </span>
            <button
              type="button"
              onClick={() => markVideoCompleted(currentVideo.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                watchedIds.includes(currentVideo.id)
                  ? 'bg-teal-50 text-teal-800 border border-teal-200'
                  : 'bg-teal-600 text-white hover:bg-teal-700'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {watchedIds.includes(currentVideo.id)
                  ? 'تم الاستماع للدرس'
                  : 'إتمام الفيديو وفتح الاختبار'}
              </span>
            </button>
          </div>
        </div>
      );
    }

    if (currentVideo.url && !currentVideo.url.startsWith('builtin://')) {
      return (
        <div className="space-y-3">
          <div className="aspect-video rounded-xl overflow-hidden bg-slate-950">
            <video
              ref={htmlVideoRef}
              key={currentVideo.url}
              controls
              onEnded={() => markVideoCompleted(currentVideo.id)}
              src={currentVideo.url}
              className="w-full h-full"
            />
          </div>
          <div className="flex items-center justify-between gap-4">
            <span className="text-xs text-slate-500">
              يُفتح اختبار هذا الفيديو تلقائياً فور انتهائه
            </span>
            <button
              type="button"
              onClick={() => markVideoCompleted(currentVideo.id)}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                watchedIds.includes(currentVideo.id)
                  ? 'bg-teal-50 text-teal-800 border border-teal-200'
                  : 'bg-slate-900 text-white hover:bg-slate-800'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {watchedIds.includes(currentVideo.id)
                  ? 'مكتمل'
                  : 'إتمام الفيديو وفتح الاختبار'}
              </span>
            </button>
          </div>
        </div>
      );
    }

    // Built-in interactive narrated visual lesson player
    return (
      <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-900 text-white">
        <div className="p-6 sm:p-8 min-h-[290px] flex flex-col justify-between gap-6 bg-gradient-to-br from-slate-900 via-slate-800 to-teal-950">
          <div className="flex items-center justify-between gap-4">
            <span className="text-xs text-teal-300 font-medium">
              {course.subjectName} · {GRADE_LABELS[course.gradeLevel]} · {currentVideo.durationLabel}
            </span>
            <button
              type="button"
              onClick={toggleSpeechNarration}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium text-white cursor-pointer"
            >
              {speechEnabled ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              <span>{speechEnabled ? 'إيقاف القراءة الصوتية' : 'استماع صوتي للدرس'}</span>
            </button>
          </div>

          <div className="space-y-3">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
              {currentVideo.title}
            </h2>
            <p className="text-sm sm:text-base text-slate-200 leading-relaxed">
              {currentVideo.description}
            </p>
            {currentVideo.keyPoints && currentVideo.keyPoints.length > 0 && (
              <ul className="space-y-1.5 pt-2 text-xs sm:text-sm text-teal-100">
                {currentVideo.keyPoints.map((pt, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="text-teal-400 font-mono">0{i + 1}.</span>
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-3 pt-2 border-t border-white/10">
            <div className="w-full h-2 bg-white/15 rounded-full overflow-hidden">
              <div
                className="h-full bg-teal-400 transition-all duration-300"
                style={{
                  width: `${watchedIds.includes(currentVideo.id) ? 100 : lessonProgress}%`,
                }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setLessonPlaying((p) => !p)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-xs sm:text-sm cursor-pointer"
                >
                  {lessonPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  <span>{lessonPlaying ? 'إيقاف مؤقت' : 'تشغيل الشرح'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setLessonProgress(100);
                    setLessonPlaying(false);
                    markVideoCompleted(currentVideo.id);
                  }}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer ${
                    watchedIds.includes(currentVideo.id)
                      ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                      : 'bg-white/10 hover:bg-white/20 text-white'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {watchedIds.includes(currentVideo.id)
                      ? 'تم الاستماع — الاختبار مفتوح بالأسفل'
                      : 'إنهاء الفيديو وفتح الاختبار'}
                  </span>
                </button>
              </div>

              <span className="font-mono text-xs text-slate-300 tabular-nums">
                {watchedIds.includes(currentVideo.id) ? 100 : lessonProgress}%
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <BalloonCelebration visible={showBalloons} />

      {/* Top Course Breadcrumb & Progress */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700 hover:text-teal-700 cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة إلى صفحة {GRADE_LABELS[course.gradeLevel]}</span>
        </button>

        <div className="flex items-center gap-3 text-sm">
          {savingProgress && (
            <span className="inline-flex items-center gap-1 text-xs text-teal-700 font-semibold">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>جاري حفظ التقدم...</span>
            </span>
          )}
          <span className="text-slate-600">تقدمك في المادة:</span>
          <span className="font-mono font-bold text-teal-700 tabular-nums">
            {courseProgressPercent}%
          </span>
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Course Header Info */}
      <section className="bg-white/90 backdrop-blur-sm border border-slate-200/80 rounded-2xl p-6 space-y-2">
        <div className="text-xs text-slate-500">
          ذاكر صح · {GRADE_LABELS[course.gradeLevel]} · {course.videos.length} فيديوهات · {course.pdfs.length} ملفات PDF ·{' '}
          اختبار تفاعلي بعد كل فيديو
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
          {course.title}
        </h1>
        <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-4xl">
          {course.fullDetails}
        </p>
      </section>

      {/* Video Player + Playlist Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-4">{renderVideoStage()}</div>

        <aside className="lg:col-span-4 bg-white/90 border border-slate-200/80 rounded-2xl p-5 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            قائمة فيديوهات الشرح ({watchedIds.length} / {course.videos.length})
          </h2>

          <div className="space-y-2">
            {course.videos.map((vid, idx) => {
              const isWatched = watchedIds.includes(vid.id);
              const isActive = idx === activeVideoIndex;
              const vQuizRes = videoQuizResults[vid.id];
              return (
                <button
                  key={vid.id}
                  type="button"
                  onClick={() => setActiveVideoIndex(idx)}
                  className={`w-full text-right p-3.5 rounded-xl border transition-all cursor-pointer flex items-start gap-3 ${
                    isActive
                      ? 'border-teal-600 bg-teal-50/70'
                      : 'border-slate-200/80 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="mt-0.5 shrink-0">
                    {isWatched ? (
                      <CheckCircle2 className="w-5 h-5 text-teal-600" />
                    ) : (
                      <Play className="w-5 h-5 text-slate-400" />
                    )}
                  </div>
                  <div className="space-y-1 min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 leading-snug">
                      {vid.title}
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      المدة: {vid.durationLabel}
                      {vQuizRes && (
                        <>
                          {' · '}
                          <span className={vQuizRes.passed ? 'text-teal-700 font-semibold' : 'text-red-700 font-semibold'}>
                            الاختبار: {vQuizRes.score}%
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>
      </section>

      {/* Bottom Interactive Section: Per-Video Quiz (directly after video) & PDF Files */}
      <section className="bg-white/95 backdrop-blur-sm border border-slate-200/90 rounded-2xl overflow-hidden shadow-xs">
        <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50/70">
          <button
            type="button"
            onClick={() => setActiveTab('quiz')}
            className={`flex items-center justify-center gap-2 py-4 px-3 text-sm font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'quiz'
                ? 'border-teal-600 text-teal-700 bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            {isCurrentVideoWatched ? (
              <ClipboardCheck className="w-4 h-4" />
            ) : (
              <Lock className="w-4 h-4 text-amber-600" />
            )}
            <span>اختبار هذا الفيديو</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('pdf')}
            className={`flex items-center justify-center gap-2 py-4 px-3 text-sm font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'pdf'
                ? 'border-teal-600 text-teal-700 bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>ملف PDF</span>
          </button>
        </div>

        <div className="p-6 sm:p-8">
          {/* TAB 1: PER-VIDEO QUIZ (Unlocks right after watching the active video & highlights wrong answers) */}
          {activeTab === 'quiz' && (
            <div className="space-y-6">
              {!currentVideo ? (
                <p className="text-sm text-slate-500">اختر درساً لعرض اختباره.</p>
              ) : !isCurrentVideoWatched ? (
                <div className="py-10 px-4 text-center space-y-3 bg-amber-50/60 border border-amber-200 rounded-xl">
                  <Lock className="w-10 h-10 text-amber-600 mx-auto" />
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    اختبار «{currentVideo.title}» مغلق حالياً
                  </h3>
                  <p className="text-sm text-slate-600 max-w-md mx-auto">
                    أكمل مشاهدة هذا الفيديو أو اضغط «إنهاء الفيديو وفتح الاختبار» ليظهر لك اختبار الدرس مباشرة مع تصحيح الإجابات الخاطئة.
                  </p>
                </div>
              ) : currentVideoQuestions.length === 0 ? (
                <div className="py-10 px-4 text-center text-sm text-slate-500">
                  لم يُضف المعلم أسئلة اختبار لهذا الفيديو بعد.
                </div>
              ) : (
                <form onSubmit={handleSubmitVideoQuiz} className="space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h3 className="font-display text-lg font-bold text-slate-900">
                        اختبار الدرس: {currentVideo.title}
                      </h3>
                      <p className="text-sm text-slate-600">
                        أجب عن الأسئلة التالية بنسبة 60% فأكثر لاجتياز الدرس، وستظهر لك أي إجابات خاطئة فور التسليم.
                      </p>
                    </div>
                    {quizAnalysis && (
                      <div
                        className={`px-4 py-2.5 rounded-xl text-sm font-bold flex items-center gap-3 ${
                          quizAnalysis.passed
                            ? 'bg-teal-50 text-teal-800 border border-teal-200'
                            : 'bg-red-50 text-red-800 border border-red-200'
                        }`}
                      >
                        <span>
                          نتيجتك: {quizAnalysis.score}% ({quizAnalysis.correctCount} من {quizAnalysis.totalCount}) ·{' '}
                          {quizAnalysis.passed ? 'أحسنت! اجتزت اختبار الفيديو' : 'يحتاج مراجعة'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Dedicated Wrong Answers Review Summary Box */}
                  {quizAnalysis && quizAnalysis.wrongItems.length > 0 && (
                    <div className="p-5 rounded-xl bg-red-50/80 border border-red-200 space-y-3">
                      <div className="flex items-center gap-2 text-red-900 font-display font-bold text-base">
                        <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
                        <span>
                          الإجابات الخاطئة التي تحتاج لمراجعتها ({quizAnalysis.wrongItems.length})
                        </span>
                      </div>
                      <div className="space-y-2.5">
                        {quizAnalysis.wrongItems.map((item, idx) => (
                          <div
                            key={item.id}
                            className="p-3.5 rounded-lg bg-white border border-red-200/80 space-y-1.5 text-sm"
                          >
                            <p className="font-bold text-slate-900">
                              {idx + 1}. {item.question}
                            </p>
                            <p className="text-red-700 flex items-center gap-1.5">
                              <XCircle className="w-4 h-4 shrink-0" />
                              <span>
                                <strong>إجابتك الخاطئة:</strong> {item.selectedText}
                              </span>
                            </p>
                            <p className="text-teal-800 flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4 shrink-0 text-teal-600" />
                              <span>
                                <strong>الإجابة الصحيحة:</strong> {item.correctText}
                              </span>
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {quizAnalysis && quizAnalysis.wrongItems.length === 0 && (
                    <div className="p-4 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 text-sm font-semibold flex items-center gap-2">
                      <CheckCircle2 className="w-5 h-5 text-teal-600 shrink-0" />
                      <span>ممتاز! جميع إجاباتك في هذا الدرس صحيحة 100%.</span>
                    </div>
                  )}

                  {/* Per-question interactive cards with inline right/wrong indicators */}
                  <div className="space-y-5">
                    {currentVideoQuestions.map((q, qIdx) => {
                      const selectedIdx = currentAnswers[q.id];
                      const isCorrect = isQuizSubmitted && selectedIdx === q.correctIndex;
                      const isWrong = isQuizSubmitted && selectedIdx !== q.correctIndex;

                      return (
                        <div
                          key={q.id}
                          className={`p-5 rounded-xl border space-y-3 transition-colors ${
                            isWrong
                              ? 'border-red-300 bg-red-50/40'
                              : isCorrect
                              ? 'border-teal-300 bg-teal-50/40'
                              : 'border-slate-200 bg-slate-50/50'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-semibold text-slate-900 text-sm sm:text-base">
                              {qIdx + 1}. {q.question}
                            </p>
                            {isQuizSubmitted && (
                              <span
                                className={`inline-flex items-center gap-1 text-xs font-bold ${
                                  isCorrect ? 'text-teal-700' : 'text-red-700'
                                }`}
                              >
                                {isCorrect ? (
                                  <>
                                    <CheckCircle2 className="w-4 h-4" />
                                    <span>إجابة صحيحة</span>
                                  </>
                                ) : (
                                  <>
                                    <XCircle className="w-4 h-4" />
                                    <span>إجابة خاطئة</span>
                                  </>
                                )}
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {q.options.map((opt, optIdx) => {
                              const selected = selectedIdx === optIdx;
                              const isOptionCorrect = optIdx === q.correctIndex;
                              let optionClass =
                                'border-slate-200 bg-white text-slate-700 hover:bg-slate-50';

                              if (isQuizSubmitted) {
                                if (isOptionCorrect) {
                                  optionClass =
                                    'border-teal-600 bg-teal-50 text-teal-950 font-semibold';
                                } else if (selected && !isOptionCorrect) {
                                  optionClass =
                                    'border-red-500 bg-red-50 text-red-900 font-semibold';
                                }
                              } else if (selected) {
                                optionClass =
                                  'border-teal-600 bg-teal-50 text-teal-950 font-semibold';
                              }

                              return (
                                <label
                                  key={optIdx}
                                  className={`flex items-center justify-between gap-2.5 p-3 rounded-lg border text-sm transition-colors ${
                                    isQuizSubmitted ? 'cursor-default' : 'cursor-pointer'
                                  } ${optionClass}`}
                                >
                                  <span className="flex items-center gap-2.5">
                                    <input
                                      type="radio"
                                      name={`${currentVideoId}-${q.id}`}
                                      disabled={isQuizSubmitted}
                                      checked={selected}
                                      onChange={() =>
                                        setAnswersByVideo((prev) => ({
                                          ...prev,
                                          [currentVideoId]: {
                                            ...(prev[currentVideoId] || {}),
                                            [q.id]: optIdx,
                                          },
                                        }))
                                      }
                                      className="accent-teal-600"
                                    />
                                    <span>{opt}</span>
                                  </span>

                                  {isQuizSubmitted && isOptionCorrect && (
                                    <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0" />
                                  )}
                                  {isQuizSubmitted && selected && !isOptionCorrect && (
                                    <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                                  )}
                                </label>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    {!isQuizSubmitted ? (
                      <button
                        type="submit"
                        disabled={
                          submittingQuiz ||
                          Object.keys(currentAnswers).length < currentVideoQuestions.length
                        }
                        className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm cursor-pointer disabled:opacity-50"
                      >
                        {submittingQuiz && <Loader2 className="w-4 h-4 animate-spin" />}
                        <span>
                          {submittingQuiz
                            ? 'جاري حفظ النتيجة...'
                            : 'تسليم إجابات اختبار الفيديو'}
                        </span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleRetryVideoQuiz}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-sm cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>إعادة اختبار هذا الفيديو</span>
                      </button>
                    )}

                    {activeVideoIndex < course.videos.length - 1 && (
                      <button
                        type="button"
                        onClick={() => setActiveVideoIndex((i) => i + 1)}
                        className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm cursor-pointer"
                      >
                        الانتقال إلى الفيديو التالي
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>
          )}

          {/* TAB 2: PDF LESSON FILES */}
          {activeTab === 'pdf' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 space-y-3">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  ملفات الدروس (PDF)
                </h3>
                {course.pdfs.length === 0 ? (
                  <p className="text-sm text-slate-500">لا توجد ملفات PDF مضافة لهذه المادة حالياً.</p>
                ) : (
                  course.pdfs.map((pdf) => {
                    const isSel = selectedPdf?.id === pdf.id;
                    return (
                      <div
                        key={pdf.id}
                        className={`p-4 rounded-xl border transition-all space-y-2 ${
                          isSel
                            ? 'border-teal-600 bg-teal-50/50'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <div className="text-xs font-semibold text-teal-700">
                          {pdf.lessonNumber}
                        </div>
                        <h4 className="font-bold text-slate-900 text-sm">{pdf.title}</h4>
                        <p className="text-xs text-slate-600">{pdf.summary}</p>
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => setSelectedPdf(pdf)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>قراءة الملف</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadPdf(pdf)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>تنزيل</span>
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="lg:col-span-7 bg-slate-50 border border-slate-200 rounded-xl p-5 min-h-[340px]">
                {selectedPdf ? (
                  selectedPdf.fileUrl && !selectedPdf.fileUrl.startsWith('generated://') ? (
                    <div className="space-y-3 h-full">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm text-slate-900">
                          {selectedPdf.lessonNumber}: {selectedPdf.title}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDownloadPdf(selectedPdf)}
                          className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                        >
                          تنزيل الملف
                        </button>
                      </div>
                      <iframe
                        src={selectedPdf.fileUrl}
                        title={selectedPdf.title}
                        className="w-full h-[380px] rounded-lg border border-slate-200 bg-white"
                      />
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="pb-3 border-b border-slate-200 flex items-center justify-between gap-2">
                        <div>
                          <span className="text-xs text-teal-700 font-semibold">
                            {selectedPdf.lessonNumber}
                          </span>
                          <h4 className="font-display text-lg font-bold text-slate-900">
                            {selectedPdf.title}
                          </h4>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDownloadPdf(selectedPdf)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                          <span>تنزيل</span>
                        </button>
                      </div>
                      <div className="text-sm text-slate-800 whitespace-pre-wrap leading-loose">
                        {selectedPdf.contentText}
                      </div>
                    </div>
                  )
                ) : (
                  <p className="text-sm text-slate-500">اختر ملفاً لعرض محتواه.</p>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      <SupportBar
        userProfile={userProfile}
        courses={allCourses}
        selectedCourseId={course.id}
        myInquiries={myInquiries}
        onInquirySent={onInquirySent}
      />
    </main>
  );
};
