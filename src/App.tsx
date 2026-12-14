import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { AlertCircle, Loader2, RefreshCw } from 'lucide-react';
import {
  assertSupabaseConfigured,
  BOOTSTRAPPED_ADMIN_EMAIL,
  DbCourseRow,
  DbEnrollmentRow,
  DbInquiryRow,
  DbLeaderboardRow,
  DbPlatformConfigRow,
  DbProfileRow,
  formatSupabaseError,
  mapCourseRow,
  mapEnrollmentRow,
  mapInquiryRow,
  mapLeaderboardRow,
  mapPlatformConfigRow,
  mapProfileRow,
  supabase,
} from './lib/supabase';
import {
  DEFAULT_COURSES,
  DEFAULT_PLATFORM_CONFIG,
  GRADE_LABELS,
} from './data/defaultPlatform';
import {
  Course,
  Enrollment,
  GradeLevel,
  Inquiry,
  LeaderboardEntry,
  PlatformConfig,
  UserProfile,
  UserRole,
} from './types';
import { AnimatedBackground } from './components/AnimatedBackground';
import { AppView, Header } from './components/Header';
import { LandingPage } from './components/LandingPage';
import { LoginPage } from './components/LoginPage';
import { CoursesPage } from './components/CoursesPage';
import { CourseDetailPage } from './components/CourseDetailPage';
import { DeveloperStudioPage } from './components/DeveloperStudioPage';
import { ChatbotWidget } from './components/ChatbotWidget';
import { ErrorBoundary } from './components/ErrorBoundary';

const PENDING_OAUTH_KEY = 'zaker_pending_oauth';

function AppContent() {
  const [authReady, setAuthReady] = useState(false);
  const [supabaseUser, setSupabaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isTeacher, setIsTeacher] = useState(false);

  const [currentView, setCurrentView] = useState<AppView>('home');
  const [teacherPreviewGrade, setTeacherPreviewGrade] = useState<GradeLevel>('1');
  const [selectedCourseId, setSelectedCourseId] = useState<string>('g1-arabic');

  const [platformConfig, setPlatformConfig] = useState<PlatformConfig>(
    DEFAULT_PLATFORM_CONFIG
  );
  const [courses, setCourses] = useState<Course[]>(DEFAULT_COURSES);
  const [topThree, setTopThree] = useState<LeaderboardEntry[]>([]);
  const [enrollments, setEnrollments] = useState<Record<string, Enrollment>>({});
  const [myInquiries, setMyInquiries] = useState<Inquiry[]>([]);

  // Explicit loading and error states for Supabase data synchronization
  const [publicLoading, setPublicLoading] = useState(true);
  const [publicError, setPublicError] = useState('');
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaceError, setWorkspaceError] = useState('');

  // Load public platform config, middle-school courses, and top-3 leaderboard from Supabase
  const loadPublicData = useCallback(async () => {
    setPublicLoading(true);
    setPublicError('');

    try {
      assertSupabaseConfigured();

      const [cfgRes, coursesRes, lbRes] = await Promise.all([
        supabase
          .from('platform_config')
          .select('*')
          .eq('id', 'platform')
          .maybeSingle<DbPlatformConfigRow>(),
        supabase
          .from('courses')
          .select('*')
          .eq('is_published', true)
          .order('sort_order', { ascending: true })
          .limit(50),
        supabase
          .from('leaderboard')
          .select('*')
          .eq('is_public', true)
          .order('overall_percent', { ascending: false })
          .order('completed_videos_count', { ascending: false })
          .limit(3),
      ]);

      const firstError = cfgRes.error || coursesRes.error || lbRes.error;
      if (firstError) {
        throw firstError;
      }

      if (cfgRes.data) {
        const mappedCfg = mapPlatformConfigRow(cfgRes.data);
        if (
          mappedCfg.brandName &&
          mappedCfg.brandName !== 'baseera' &&
          mappedCfg.slides.length > 0
        ) {
          setPlatformConfig({ ...DEFAULT_PLATFORM_CONFIG, ...mappedCfg });
        } else {
          setPlatformConfig({
            ...DEFAULT_PLATFORM_CONFIG,
            backgroundStyle:
              mappedCfg.backgroundStyle || DEFAULT_PLATFORM_CONFIG.backgroundStyle,
            accentTheme:
              mappedCfg.accentTheme || DEFAULT_PLATFORM_CONFIG.accentTheme,
          });
        }
      }

      if (coursesRes.data && coursesRes.data.length > 0) {
        const dbCourses = (coursesRes.data as DbCourseRow[])
          .map(mapCourseRow)
          .filter(
            (c) =>
              (c.gradeLevel === '1' || c.gradeLevel === '2' || c.gradeLevel === '3') &&
              Boolean(c.subjectName)
          );

        if (dbCourses.length > 0) {
          const mergedMap = new Map<string, Course>();
          DEFAULT_COURSES.forEach((c) => mergedMap.set(c.id, c));
          dbCourses.forEach((c) => mergedMap.set(c.id, c));
          const mergedList = Array.from(mergedMap.values()).sort(
            (a, b) => (a.order || 0) - (b.order || 0)
          );
          setCourses(mergedList);
        } else {
          setCourses(DEFAULT_COURSES);
        }
      } else {
        setCourses(DEFAULT_COURSES);
      }

      if (lbRes.data) {
        setTopThree((lbRes.data as DbLeaderboardRow[]).map(mapLeaderboardRow));
      } else {
        setTopThree([]);
      }
    } catch (err) {
      setPublicError(
        formatSupabaseError(err, 'تعذر تحميل بيانات المنصة من Supabase.')
      );
      setCourses(DEFAULT_COURSES);
    } finally {
      setPublicLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPublicData();
  }, [loadPublicData]);

  // Load authenticated user's profile, enrollments, and inquiries from Supabase
  const loadUserWorkspace = useCallback(async (user: User) => {
    setWorkspaceLoading(true);
    setWorkspaceError('');

    try {
      assertSupabaseConfigured();

      const isAdminEmail =
        (user.email || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

      // Check pending OAuth role/grade choice if redirected back from Google Sign-In
      let pendingOAuth: { role?: UserRole; grade?: GradeLevel } | null = null;
      try {
        const rawPending = sessionStorage.getItem(PENDING_OAUTH_KEY);
        if (rawPending) {
          pendingOAuth = JSON.parse(rawPending);
          sessionStorage.removeItem(PENDING_OAUTH_KEY);
        }
      } catch {
        pendingOAuth = null;
      }

      // 1. Check teacher membership
      let teacherFlag = isAdminEmail;
      if (!teacherFlag) {
        const { data: teacherRow, error: teacherErr } = await supabase
          .from('teachers')
          .select('id')
          .eq('id', user.id)
          .maybeSingle();
        if (!teacherErr && teacherRow) {
          teacherFlag = true;
        }
      }
      setIsTeacher(teacherFlag);

      // 2. Fetch or create user profile
      const { data: profileRow, error: profileErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle<DbProfileRow>();

      if (profileErr) {
        throw profileErr;
      }

      const fallbackName =
        (user.user_metadata?.full_name as string) ||
        (user.user_metadata?.name as string) ||
        user.email?.split('@')[0] ||
        'طالب ذاكر صح';

      if (profileRow) {
        const mapped = mapProfileRow(profileRow);
        let effectiveGrade: GradeLevel | 'all' =
          mapped.grade === '1' ||
          mapped.grade === '2' ||
          mapped.grade === '3' ||
          mapped.grade === 'all'
            ? mapped.grade
            : teacherFlag
            ? 'all'
            : '1';

        if (!teacherFlag && pendingOAuth?.grade && pendingOAuth.grade !== effectiveGrade) {
          effectiveGrade = pendingOAuth.grade;
          await supabase
            .from('profiles')
            .update({ grade: effectiveGrade, updated_at: new Date().toISOString() })
            .eq('id', user.id);
        }

        setUserProfile({
          ...mapped,
          role: teacherFlag ? 'teacher' : mapped.role,
          grade: teacherFlag ? 'all' : effectiveGrade,
        });
      } else {
        const initialRole: UserRole = teacherFlag ? 'teacher' : 'learner';
        const initialGrade: GradeLevel | 'all' = teacherFlag
          ? 'all'
          : pendingOAuth?.grade || '1';

        const { data: insertedProfile, error: insertErr } = await supabase
          .from('profiles')
          .upsert(
            {
              id: user.id,
              display_name: fallbackName,
              email: user.email || '',
              role: initialRole,
              grade: initialGrade,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'id' }
          )
          .select('*')
          .single<DbProfileRow>();

        if (insertErr) {
          throw insertErr;
        }

        setUserProfile(mapProfileRow(insertedProfile));

        // Ensure initial leaderboard entry
        await supabase.from('leaderboard').upsert(
          {
            user_id: user.id,
            display_name: fallbackName,
            overall_percent: 0,
            completed_videos_count: 0,
            passed_quizzes_count: 0,
            is_public: true,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        );
      }

      // 3. Load enrollments (video progress & quiz results)
      const { data: enrRows, error: enrErr } = await supabase
        .from('enrollments')
        .select('*')
        .eq('user_id', user.id)
        .limit(50);

      if (enrErr) {
        throw enrErr;
      }

      const enrMap: Record<string, Enrollment> = {};
      (enrRows as DbEnrollmentRow[] | null)?.forEach((row) => {
        const item = mapEnrollmentRow(row);
        enrMap[item.courseId] = item;
      });
      setEnrollments(enrMap);

      // 4. Load learner inquiries
      const { data: inqRows, error: inqErr } = await supabase
        .from('inquiries')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(50);

      if (inqErr) {
        throw inqErr;
      }

      setMyInquiries(((inqRows as DbInquiryRow[]) || []).map(mapInquiryRow));

      if (pendingOAuth) {
        setCurrentView(teacherFlag ? 'developer' : 'courses');
      }
    } catch (err) {
      setWorkspaceError(
        formatSupabaseError(err, 'تعذر تحميل بيانات حسابك وتقدمك الدراسي من Supabase.')
      );
    } finally {
      setWorkspaceLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    supabase.auth
      .getSession()
      .then(async ({ data: { session } }) => {
        if (!active) return;
        const user = session?.user ?? null;
        setSupabaseUser(user);
        if (user) {
          await loadUserWorkspace(user);
        }
        if (active) setAuthReady(true);
      })
      .catch(() => {
        if (active) setAuthReady(true);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (!active) return;
      const user = session?.user ?? null;
      setSupabaseUser(user);
      if (user) {
        await loadUserWorkspace(user);
      } else {
        setUserProfile(null);
        setIsTeacher(false);
        setEnrollments({});
        setMyInquiries([]);
        setWorkspaceError('');
      }
      setAuthReady(true);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadUserWorkspace]);

  // Completely isolate Grade 1, Grade 2, and Grade 3 for learners
  const activeGrade: GradeLevel = useMemo(() => {
    if (
      !isTeacher &&
      userProfile &&
      (userProfile.grade === '1' || userProfile.grade === '2' || userProfile.grade === '3')
    ) {
      return userProfile.grade;
    }
    return teacherPreviewGrade;
  }, [isTeacher, userProfile, teacherPreviewGrade]);

  const gradeCourses = useMemo(
    () => courses.filter((c) => c.gradeLevel === activeGrade),
    [courses, activeGrade]
  );

  // Compute overall video completion % for the active grade's courses
  const { totalVideosCount, totalWatchedVideos, overallPercent, passedQuizzesCount } =
    useMemo(() => {
      let totalVids = 0;
      let watchedVids = 0;
      let passedQuizzes = 0;

      gradeCourses.forEach((c) => {
        totalVids += c.videos.length;
        const enr = enrollments[c.id];
        if (enr) {
          const validIds = new Set(c.videos.map((v) => v.id));
          watchedVids += (enr.watchedVideoIds || []).filter((id) => validIds.has(id)).length;
          if (enr.videoQuizResults) {
            passedQuizzes += Object.values(enr.videoQuizResults).filter((r) => r.passed).length;
          } else if (enr.quizPassed) {
            passedQuizzes += 1;
          }
        }
      });

      const pct = totalVids > 0 ? Math.min(100, Math.round((watchedVids / totalVids) * 100)) : 0;
      return {
        totalVideosCount: totalVids,
        totalWatchedVideos: watchedVids,
        overallPercent: pct,
        passedQuizzesCount: passedQuizzes,
      };
    }, [gradeCourses, enrollments]);

  // Sync leaderboard entry whenever learner progress changes
  const handleProgressUpdated = async () => {
    if (!supabaseUser) return;
    await loadUserWorkspace(supabaseUser);

    try {
      const { data: enrRows, error: enrErr } = await supabase
        .from('enrollments')
        .select('*')
        .eq('user_id', supabaseUser.id)
        .limit(50);

      if (enrErr) throw enrErr;

      let totalVids = 0;
      let watchedVids = 0;
      let passedQ = 0;
      const enrMap: Record<string, Enrollment> = {};

      (enrRows as DbEnrollmentRow[] | null)?.forEach((row) => {
        const item = mapEnrollmentRow(row);
        enrMap[item.courseId] = item;
      });

      gradeCourses.forEach((c) => {
        totalVids += c.videos.length;
        const enr = enrMap[c.id];
        if (enr) {
          const validIds = new Set(c.videos.map((v) => v.id));
          watchedVids += (enr.watchedVideoIds || []).filter((id) => validIds.has(id)).length;
          if (enr.videoQuizResults) {
            passedQ += Object.values(enr.videoQuizResults).filter((r) => r.passed).length;
          } else if (enr.quizPassed) {
            passedQ += 1;
          }
        }
      });

      const pct = totalVids > 0 ? Math.min(100, Math.round((watchedVids / totalVids) * 100)) : 0;
      const nameForLeaderboard =
        userProfile?.displayName ||
        (supabaseUser.user_metadata?.full_name as string) ||
        supabaseUser.email?.split('@')[0] ||
        'طالب';

      const { error: lbErr } = await supabase.from('leaderboard').upsert(
        {
          user_id: supabaseUser.id,
          display_name: nameForLeaderboard,
          overall_percent: pct,
          completed_videos_count: watchedVids,
          passed_quizzes_count: passedQ,
          is_public: true,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      );

      if (lbErr) throw lbErr;
      await loadPublicData();
    } catch (err) {
      setWorkspaceError(
        formatSupabaseError(err, 'تم حفظ التقدم ولكن تعذر تحديث لوحة المتصدرين.')
      );
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setCurrentView('home');
  };

  const handleLoginSuccess = async (role: UserRole, grade: GradeLevel | 'all') => {
    if (grade === '1' || grade === '2' || grade === '3') {
      setTeacherPreviewGrade(grade);
    }
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      await loadUserWorkspace(user);
      await loadPublicData();
    }
    setCurrentView(role === 'teacher' ? 'developer' : 'courses');
  };

  const activeCourse =
    gradeCourses.find((c) => c.id === selectedCourseId) || gradeCourses[0];

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#F6F8FB] text-slate-700 font-display">
        <Loader2 className="w-8 h-8 animate-spin text-teal-600" />
        <span className="text-sm font-semibold">جاري تحميل منصة ذاكر صح والاتصال بقاعدة البيانات...</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col relative">
      <AnimatedBackground
        styleType={platformConfig.backgroundStyle}
        accentTheme={platformConfig.accentTheme}
      />

      <Header
        brandName={platformConfig.brandName}
        currentView={currentView}
        onNavigate={(view) => {
          if ((view === 'courses' || view === 'course-detail') && !userProfile) {
            setCurrentView('login');
            return;
          }
          if (view === 'developer' && !isTeacher) {
            setCurrentView('login');
            return;
          }
          setCurrentView(view);
        }}
        userProfile={userProfile}
        isTeacher={isTeacher}
        onLogout={handleLogout}
        topThree={topThree}
        overallPercent={userProfile ? overallPercent : null}
      />

      {/* Global Supabase Loading / Error Banners */}
      {(publicError || workspaceError) && (
        <div className="max-w-7xl mx-auto w-full px-4 sm:px-6 pt-4">
          <div
            role="alert"
            className="bg-red-50/95 border border-red-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-red-900"
          >
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
              <span>{workspaceError || publicError}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                loadPublicData();
                if (supabaseUser) loadUserWorkspace(supabaseUser);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>إعادة المحاولة</span>
            </button>
          </div>
        </div>
      )}

      <div className="flex-1">
        {currentView === 'home' && (
          <LandingPage
            config={platformConfig}
            courses={courses}
            isSignedIn={Boolean(userProfile)}
            onGoToLogin={() => setCurrentView('login')}
            onGoToCourses={() => setCurrentView('courses')}
          />
        )}

        {currentView === 'login' && (
          <LoginPage
            onSuccess={handleLoginSuccess}
            onBackHome={() => setCurrentView('home')}
          />
        )}

        {currentView === 'courses' && userProfile && (
          <CoursesPage
            userProfile={userProfile}
            isTeacher={isTeacher}
            activeGrade={activeGrade}
            onTeacherChangeGrade={(g) => setTeacherPreviewGrade(g)}
            courses={gradeCourses}
            enrollments={enrollments}
            overallPercent={overallPercent}
            totalWatchedVideos={totalWatchedVideos}
            totalVideosCount={totalVideosCount}
            isLoading={publicLoading || workspaceLoading}
            loadError={publicError || workspaceError}
            onRetryLoad={() => {
              loadPublicData();
              if (supabaseUser) loadUserWorkspace(supabaseUser);
            }}
            onSelectCourse={(courseId) => {
              setSelectedCourseId(courseId);
              setCurrentView('course-detail');
            }}
            myInquiries={myInquiries}
            onInquirySent={() => supabaseUser && loadUserWorkspace(supabaseUser)}
          />
        )}

        {currentView === 'course-detail' && userProfile && activeCourse && (
          <CourseDetailPage
            userProfile={userProfile}
            course={activeCourse}
            allCourses={gradeCourses}
            enrollment={enrollments[activeCourse.id]}
            myInquiries={myInquiries}
            onBack={() => setCurrentView('courses')}
            onProgressUpdated={handleProgressUpdated}
            onInquirySent={() => supabaseUser && loadUserWorkspace(supabaseUser)}
          />
        )}

        {currentView === 'developer' && isTeacher && (
          <DeveloperStudioPage
            config={platformConfig}
            courses={courses}
            onRefreshPlatform={loadPublicData}
          />
        )}
      </div>

      {/* Persistent Footer */}
      <footer className="border-t border-slate-200/80 bg-white/70 backdrop-blur-xs py-5 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>
            منصة {platformConfig.brandName} التعليمية للمرحلة الإعدادية
          </span>
          <span className="tabular-nums">
            {passedQuizzesCount > 0 && userProfile
              ? `اختبارات الدروس المجتازة (${GRADE_LABELS[activeGrade]}): ${passedQuizzesCount} من ${totalVideosCount}`
              : 'الصف الأول الإعدادي · الصف الثاني الإعدادي · الصف الثالث الإعدادي'}
          </span>
        </div>
      </footer>

      {/* Global Multimedia AI Chatbot across all pages */}
      <ChatbotWidget courses={userProfile ? gradeCourses : courses} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
