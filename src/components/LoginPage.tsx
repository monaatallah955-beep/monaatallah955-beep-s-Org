import React, { useState } from 'react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import {
  GraduationCap,
  ShieldCheck,
  Mail,
  Lock,
  User,
  KeyRound,
  ArrowRight,
  BookOpen,
  Loader2,
} from 'lucide-react';
import {
  assertSupabaseConfigured,
  BOOTSTRAPPED_ADMIN_EMAIL,
  formatSupabaseError,
  isSupabaseConfigured,
  supabase,
} from '../lib/supabase';
import { GRADE_LABELS } from '../data/defaultPlatform';
import { GradeLevel, UserRole } from '../types';

interface LoginPageProps {
  onSuccess: (role: UserRole, grade: GradeLevel | 'all') => void;
  onBackHome: () => void;
}

const PENDING_OAUTH_KEY = 'zaker_pending_oauth';

export const LoginPage: React.FC<LoginPageProps> = ({ onSuccess, onBackHome }) => {
  const [selectedRole, setSelectedRole] = useState<UserRole>('learner');
  const [selectedGrade, setSelectedGrade] = useState<GradeLevel>('1');
  const [teacherCode, setTeacherCode] = useState('');
  const [codeConfigured, setCodeConfigured] = useState<boolean | null>(null);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  React.useEffect(() => {
    fetch('/api/auth/teacher-code-status')
      .then((r) => r.json())
      .then((d) => setCodeConfigured(Boolean(d?.configured)))
      .catch(() => setCodeConfigured(false));
  }, []);

  const finalizeUserSession = async (
    user: SupabaseUser,
    accessToken: string,
    fallbackName: string,
    allowOwnerReset = false
  ) => {
    const userEmail = user.email || '';
    const isAdminEmail =
      userEmail.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

    let finalRole: UserRole = selectedRole;
    const finalGrade: GradeLevel | 'all' = finalRole === 'teacher' ? 'all' : selectedGrade;

    if (selectedRole === 'teacher') {
      const trimmedCode = teacherCode.trim();
      if (!allowOwnerReset && trimmedCode.length < 4) {
        await supabase.auth.signOut();
        throw new Error('يرجى كتابة كود المعلم (4 أحرف على الأقل) للمتابعة كمعلم.');
      }

      if (isAdminEmail) {
        if (trimmedCode.length >= 4) {
          try {
            await supabase.from('teacher_settings').upsert(
              {
                id: 'teacherAuth',
                access_code: trimmedCode,
                updated_at: new Date().toISOString(),
              },
              { onConflict: 'id' }
            );
          } catch {
            // Non-blocking
          }

          await fetch('/api/auth/claim-teacher-code', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({ code: trimmedCode }),
          }).catch(() => {});
        }

        await supabase.from('teachers').upsert(
          {
            id: user.id,
            display_name: fallbackName,
          },
          { onConflict: 'id' }
        );
      } else {
        // Verify teacher code via secure Supabase RPC first, or server verification
        const { data: rpcOk, error: rpcErr } = await supabase.rpc(
          'register_as_teacher',
          {
            submitted_code: trimmedCode,
            teacher_name: fallbackName,
          }
        );

        if (rpcErr || !rpcOk) {
          // Also check server-side TEACHER_ACCESS_CODE if configured
          const verifyRes = await fetch('/api/auth/verify-teacher-code', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({ code: trimmedCode }),
          }).catch(() => null);

          const verifyJson = verifyRes ? await verifyRes.json().catch(() => null) : null;
          if (!verifyJson?.valid) {
            await supabase.auth.signOut();
            throw new Error(
              rpcErr
                ? formatSupabaseError(
                    rpcErr,
                    'كود المعلم غير صحيح أو لم يتم تفعيله بعد من مدير المنصة.'
                  )
                : 'كود المعلم غير صحيح. يرجى التأكد من الكود والمحاولة مجدداً.'
            );
          }
        }
      }
      finalRole = 'teacher';
    }

    // Create or update user profile in Supabase
    const { error: profileErr } = await supabase.from('profiles').upsert(
      {
        id: user.id,
        display_name: fallbackName,
        email: userEmail,
        role: finalRole,
        grade: finalGrade,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' }
    );

    if (profileErr) {
      throw new Error(formatSupabaseError(profileErr, 'تعذر حفظ بيانات الملف الشخصي.'));
    }

    // Ensure PII-free leaderboard row exists
    const { data: existingLb } = await supabase
      .from('leaderboard')
      .select('user_id')
      .eq('user_id', user.id)
      .maybeSingle();

    if (!existingLb) {
      await supabase.from('leaderboard').insert({
        user_id: user.id,
        display_name: fallbackName,
        overall_percent: 0,
        completed_videos_count: 0,
        passed_quizzes_count: 0,
        is_public: true,
      });
    }

    onSuccess(finalRole, finalGrade);
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setInfoMsg('');
    if (!isSupabaseConfigured) {
      setErrorMsg(
        'لم يتم ضبط إعدادات Supabase في متغيرات البيئة بعد (VITE_SUPABASE_URL و VITE_SUPABASE_PUBLISHABLE_KEY).'
      );
      return;
    }

    setLoading(true);
    try {
      assertSupabaseConfigured();
      try {
        sessionStorage.setItem(
          PENDING_OAUTH_KEY,
          JSON.stringify({
            role: selectedRole,
            grade: selectedGrade,
          })
        );
      } catch {
        // Ignore storage errors in restricted contexts
      }

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (error) {
        throw error;
      }
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, 'تعذر تسجيل الدخول عبر جوجل.'));
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    if (!email.trim() || !password.trim()) {
      setErrorMsg('يرجى إدخال البريد الإلكتروني وكلمة المرور.');
      return;
    }

    if (selectedRole === 'teacher' && teacherCode.trim().length < 4) {
      setErrorMsg('يرجى إدخال كود المعلم (4 أحرف أو أرقام على الأقل).');
      return;
    }

    setLoading(true);
    try {
      assertSupabaseConfigured();

      if (authMode === 'signup') {
        const nameToUse = displayName.trim() || email.split('@')[0];
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: nameToUse,
              grade: selectedRole === 'teacher' ? 'all' : selectedGrade,
            },
            emailRedirectTo: window.location.origin,
          },
        });

        if (error) throw error;

        if (!data.session || !data.user) {
          setInfoMsg(
            'تم إنشاء الحساب وإرسال رابط التفعيل إلى بريدك الإلكتروني. يرجى تأكيد البريد الإلكتروني ثم تسجيل الدخول.'
          );
          setLoading(false);
          return;
        }

        await finalizeUserSession(data.user, data.session.access_token, nameToUse);
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) throw error;
        if (!data.session || !data.user) {
          throw new Error('تعذر إنشاء جلسة تسجيل الدخول.');
        }

        const resolvedName =
          (data.user.user_metadata?.full_name as string) ||
          (data.user.user_metadata?.name as string) ||
          email.split('@')[0];

        await finalizeUserSession(data.user, data.session.access_token, resolvedName);
      }
    } catch (err) {
      setErrorMsg(formatSupabaseError(err, 'حدث خطأ أثناء تسجيل الدخول.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="max-w-xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
      <div className="mb-4">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
          <span>العودة إلى الصفحة الرئيسية</span>
        </button>
      </div>

      <section className="bg-white/90 backdrop-blur-md border border-slate-200/90 rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
            تسجيل الدخول إلى ذاكر صح
          </h1>
          <p className="text-sm text-slate-600">
            منصة المرحلة الإعدادية — اختر صفتك أولاً ثم سجّل دخولك بالبريد الإلكتروني أو حساب جوجل
          </p>
        </div>

        {/* Role Selection: Learner vs Teacher */}
        <div className="space-y-2">
          <label className="block text-sm font-semibold text-slate-800">
            هل أنت متعلم أم معلم؟
          </label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedRole('learner');
                setErrorMsg('');
              }}
              className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl border text-sm font-semibold transition-all cursor-pointer ${
                selectedRole === 'learner'
                  ? 'border-teal-600 bg-teal-50 text-teal-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <GraduationCap className="w-4 h-4" />
              <span>متعلم</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSelectedRole('teacher');
                setErrorMsg('');
              }}
              className={`flex items-center justify-center gap-2 py-3 px-4 rounded-xl border text-sm font-semibold transition-all cursor-pointer ${
                selectedRole === 'teacher'
                  ? 'border-blue-600 bg-blue-50 text-blue-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              <span>معلم</span>
            </button>
          </div>
        </div>

        {/* Grade Selector (appears ONLY when Learner is selected) */}
        {selectedRole === 'learner' && (
          <div className="p-4 rounded-xl bg-teal-50/70 border border-teal-200 space-y-3">
            <label className="flex items-center gap-2 text-sm font-semibold text-teal-950">
              <BookOpen className="w-4 h-4 text-teal-700" />
              <span>اختر الصف الدراسي في المرحلة الإعدادية</span>
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {(['1', '2', '3'] as GradeLevel[]).map((grade) => {
                const active = selectedGrade === grade;
                return (
                  <button
                    key={grade}
                    type="button"
                    onClick={() => setSelectedGrade(grade)}
                    className={`py-2.5 px-3 rounded-lg border text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                      active
                        ? 'border-teal-600 bg-teal-600 text-white shadow-xs'
                        : 'border-teal-200 bg-white text-slate-700 hover:bg-teal-50'
                    }`}
                  >
                    {grade === '1'
                      ? 'الصف الأول'
                      : grade === '2'
                      ? 'الصف الثاني'
                      : 'الصف الثالث'}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-teal-900/80">
              سيتم فتح صفحة {GRADE_LABELS[selectedGrade]} المنفصلة بموادها ودروسها واختباراتها.
            </p>
          </div>
        )}

        {/* Teacher Code Box (appears ONLY when Teacher is selected) */}
        {selectedRole === 'teacher' && (
          <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2.5">
            <label
              htmlFor="teacher-code-input"
              className="flex items-center gap-2 text-sm font-semibold text-blue-900"
            >
              <KeyRound className="w-4 h-4 text-blue-700" />
              <span>كود المعلم للدخول إلى صفحة المعلم والتطوير</span>
            </label>
            <input
              id="teacher-code-input"
              type="password"
              value={teacherCode}
              onChange={(e) => setTeacherCode(e.target.value)}
              placeholder="اكتب كود المعلم هنا (4 أحرف أو أرقام على الأقل)..."
              className="w-full px-3.5 py-2.5 rounded-lg border border-blue-200 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <p className="text-xs text-blue-800/80">
              {codeConfigured === false
                ? 'أول تسجيل دخول لمالك المنصة: اكتب الكود الذي ترغب باعتماده ككود للمعلمين ليتم حفظه تلقائياً.'
                : 'أدخل كود المعلم المعتمد للدخول إلى صفحة المعلم وإدارة مواد الصفوف الثلاثة واختباراتها.'}
            </p>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800"
          >
            {errorMsg}
          </div>
        )}

        {infoMsg && (
          <div className="p-3.5 rounded-xl bg-teal-50 border border-teal-200 text-sm text-teal-900">
            {infoMsg}
          </div>
        )}

        {/* Google Sign-In Button */}
        <button
          type="button"
          disabled={loading}
          onClick={handleGoogleSignIn}
          className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60"
        >
          {loading ? (
            <Loader2 className="w-5 h-5 animate-spin text-teal-600" />
          ) : (
            <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
          )}
          <span>{loading ? 'جاري التحقق من الحساب...' : 'المتابعة باستخدام حساب جوجل'}</span>
        </button>

        <div className="relative flex items-center py-1">
          <div className="flex-grow border-t border-slate-200" />
          <span className="shrink-0 mx-3 text-xs text-slate-400">أو عبر البريد الإلكتروني</span>
          <div className="flex-grow border-t border-slate-200" />
        </div>

        {/* Email & Password Form */}
        <form onSubmit={handleEmailSubmit} className="space-y-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setAuthMode('signin')}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                authMode === 'signin'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              تسجيل دخول حالي
            </button>
            <button
              type="button"
              onClick={() => setAuthMode('signup')}
              className={`flex-1 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                authMode === 'signup'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              إنشاء حساب جديد
            </button>
          </div>

          {authMode === 'signup' && (
            <div className="space-y-1.5">
              <label htmlFor="name-input" className="block text-xs font-semibold text-slate-700">
                الاسم الكامل (يظهر في لوحة المتصدرين)
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
                <input
                  id="name-input"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="مثال: سارة أحمد"
                  className="w-full pr-9 pl-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="email-input" className="block text-xs font-semibold text-slate-700">
              البريد الإلكتروني
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
              <input
                id="email-input"
                type="email"
                required
                dir="ltr"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full pr-9 pl-3 py-2.5 rounded-lg border border-slate-200 text-sm text-right focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="password-input" className="block text-xs font-semibold text-slate-700">
              كلمة المرور
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-3" />
              <input
                id="password-input"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pr-9 pl-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm transition-colors cursor-pointer disabled:opacity-60"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {loading
                ? 'جاري الاتصال بقاعدة البيانات...'
                : authMode === 'signup'
                ? 'إنشاء الحساب والدخول'
                : 'تسجيل الدخول'}
            </span>
          </button>
        </form>
      </section>
    </main>
  );
};
