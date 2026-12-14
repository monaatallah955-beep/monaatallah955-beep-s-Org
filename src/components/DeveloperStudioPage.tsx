import React, { useEffect, useState } from 'react';
import {
  Layout,
  BookOpen,
  ClipboardCheck,
  MessageSquare,
  KeyRound,
  Plus,
  Trash2,
  Save,
  Upload,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Database,
} from 'lucide-react';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  DbInquiryRow,
  formatSupabaseError,
  mapCourseToRow,
  mapInquiryRow,
  supabase,
} from '../lib/supabase';
import { GRADE_LABELS } from '../data/defaultPlatform';
import {
  AccentTheme,
  BackgroundStyle,
  Course,
  GradeLevel,
  Inquiry,
  PlatformConfig,
} from '../types';

interface DeveloperStudioPageProps {
  config: PlatformConfig;
  courses: Course[];
  onRefreshPlatform: () => void;
}

type StudioTab = 'homepage' | 'courses' | 'quizzes' | 'inquiries' | 'settings';

export const DeveloperStudioPage: React.FC<DeveloperStudioPageProps> = ({
  config,
  courses,
  onRefreshPlatform,
}) => {
  const [activeTab, setActiveTab] = useState<StudioTab>('homepage');
  const [draftConfig, setDraftConfig] = useState<PlatformConfig>(config);
  const [draftCourses, setDraftCourses] = useState<Course[]>(courses);
  const [selectedGrade, setSelectedGrade] = useState<GradeLevel>('1');
  const [selectedCourseId, setSelectedCourseId] = useState<string>(
    courses.find((c) => c.gradeLevel === '1')?.id || courses[0]?.id || ''
  );
  const [selectedQuizVideoId, setSelectedQuizVideoId] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [loadingStudio, setLoadingStudio] = useState(false);
  const [saveToast, setSaveToast] = useState('');
  const [studioError, setStudioError] = useState('');

  // Teacher operational lists
  const [allInquiries, setAllInquiries] = useState<Inquiry[]>([]);
  const [inquiryGradeFilter, setInquiryGradeFilter] = useState<'all' | GradeLevel>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [teacherAccessCode, setTeacherAccessCode] = useState('');
  const [isBootstrappedAdmin, setIsBootstrappedAdmin] = useState(false);

  useEffect(() => {
    setDraftConfig(config);
  }, [config]);

  useEffect(() => {
    setDraftCourses(courses);
  }, [courses]);

  // Keep selectedCourseId and selectedQuizVideoId synchronized
  const gradeCourses = draftCourses.filter((c) => c.gradeLevel === selectedGrade);
  const selectedCourse =
    gradeCourses.find((c) => c.id === selectedCourseId) || gradeCourses[0];
  const selectedQuizVideo =
    selectedCourse?.videos.find((v) => v.id === selectedQuizVideoId) ||
    selectedCourse?.videos[0];

  const handleSelectGrade = (grade: GradeLevel) => {
    setSelectedGrade(grade);
    const firstInGrade = draftCourses.find((c) => c.gradeLevel === grade);
    if (firstInGrade) {
      setSelectedCourseId(firstInGrade.id);
      setSelectedQuizVideoId(firstInGrade.videos[0]?.id || '');
    }
  };

  const showToast = (msg: string) => {
    setSaveToast(msg);
    setStudioError('');
    setTimeout(() => setSaveToast(''), 3200);
  };

  // Load inquiries and admin teacher code from Supabase
  const loadStudioRecords = async () => {
    setLoadingStudio(true);
    setStudioError('');
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const isAdmin =
        (user.email || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
      setIsBootstrappedAdmin(isAdmin);

      const { data: inqRows, error: inqErr } = await supabase
        .from('inquiries')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);

      if (inqErr) throw inqErr;

      const inqs: Inquiry[] = ((inqRows as DbInquiryRow[]) || []).map(mapInquiryRow);
      setAllInquiries(inqs);
      const rInit: Record<string, string> = {};
      inqs.forEach((inq) => {
        if (inq.id) rInit[inq.id] = inq.reply || '';
      });
      setReplyDrafts(rInit);

      if (isAdmin) {
        const { data: codeRow } = await supabase
          .from('teacher_settings')
          .select('access_code')
          .eq('id', 'teacherAuth')
          .maybeSingle();
        if (codeRow?.access_code) {
          setTeacherAccessCode(codeRow.access_code);
        }
      }
    } catch (err) {
      setStudioError(
        formatSupabaseError(err, 'تعذر تحميل بيانات الاستفسارات والإعدادات من Supabase.')
      );
    } finally {
      setLoadingStudio(false);
    }
  };

  useEffect(() => {
    loadStudioRecords();
  }, []);

  // Upload media helper for images, videos, PDFs in Teacher Studio
  const uploadAssetFile = async (file: File): Promise<string> => {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.access_token) throw new Error('يرجى تسجيل الدخول.');
    const formData = new FormData();
    formData.append('file', file);
    const res = await fetch('/api/uploads', {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.access_token}` },
      body: formData,
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error || 'فشل رفع الملف');
    return json.url;
  };

  // Save Platform Config (Homepage slides + animated background + accent)
  const handleSavePlatformConfig = async () => {
    setSaving(true);
    setStudioError('');
    try {
      const { error } = await supabase.from('platform_config').upsert(
        {
          id: 'platform',
          brand_name: (draftConfig.brandName || 'ذاكر صح').slice(0, 60),
          hero_tagline: draftConfig.heroTagline.slice(0, 240),
          background_style: draftConfig.backgroundStyle,
          accent_theme: draftConfig.accentTheme,
          slides: draftConfig.slides.slice(0, 5),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );
      if (error) throw error;
      onRefreshPlatform();
      showToast('تم حفظ إعدادات الصفحة الرئيسية والخلفية المتحركة في Supabase بنجاح.');
    } catch (err) {
      setStudioError(formatSupabaseError(err, 'تعذر حفظ إعدادات الصفحة الرئيسية.'));
    } finally {
      setSaving(false);
    }
  };

  const updateSelectedCourse = (updater: (c: Course) => Course) => {
    if (!selectedCourse) return;
    setDraftCourses((prev) =>
      prev.map((c) => (c.id === selectedCourse.id ? updater(c) : c))
    );
  };

  const handleSaveCourse = async (courseToSave: Course) => {
    setSaving(true);
    setStudioError('');
    try {
      const { error } = await supabase.from('courses').upsert(
        {
          ...mapCourseToRow(courseToSave),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );
      if (error) throw error;
      onRefreshPlatform();
      showToast(
        `تم حفظ تعديلات مادة ${courseToSave.subjectName} (${GRADE_LABELS[courseToSave.gradeLevel]}) في Supabase بنجاح.`
      );
    } catch (err) {
      setStudioError(formatSupabaseError(err, 'تعذر حفظ تعديلات المادة في قاعدة البيانات.'));
    } finally {
      setSaving(false);
    }
  };

  const handleSyncAllCoursesToSupabase = async () => {
    setSaving(true);
    setStudioError('');
    try {
      const rows = draftCourses.map((c) => ({
        ...mapCourseToRow(c),
        updated_at: new Date().toISOString(),
      }));
      const { error } = await supabase
        .from('courses')
        .upsert(rows, { onConflict: 'id' });
      if (error) throw error;
      onRefreshPlatform();
      showToast(`تمت مزامنة ${rows.length} مادة إلى قاعدة بيانات Supabase بنجاح.`);
    } catch (err) {
      setStudioError(formatSupabaseError(err, 'تعذر مزامنة المواد مع Supabase.'));
    } finally {
      setSaving(false);
    }
  };

  const handleAddNewCourseForGrade = async () => {
    const newId = `g${selectedGrade}-custom-${Date.now()}`;
    const firstVideoId = `${newId}-v1`;
    const newCourse: Course = {
      id: newId,
      gradeLevel: selectedGrade,
      title: `مادة جديدة — ${GRADE_LABELS[selectedGrade]}`,
      subjectName: 'مادة إضافية',
      shortDesc: 'شرح دروس المادة وتدريباتها للمرحلة الإعدادية.',
      fullDetails: 'تفاصيل المنهج والفيديوهات وملفات PDF الخاصة بالمادة.',
      imageUrl: '/src/assets/images/course_gemini_visual_1797086787682.jpg',
      animationStyle: 'float',
      accentColor: '#0D9488',
      order: gradeCourses.length + 1,
      isPublished: true,
      videos: [
        {
          id: firstVideoId,
          title: 'الدرس الأول: مقدمة المادة',
          description: 'شرح تمهيدي لأهم نقاط الدرس الأول.',
          url: `builtin://${newId}-1`,
          durationLabel: '06:00',
          keyPoints: ['نقطة أساسية أولى', 'تطبيق عملي مبسط'],
        },
      ],
      pdfs: [
        {
          id: `${newId}-pdf-1`,
          lessonNumber: 'الدرس الأول',
          title: 'ملخص الدرس الأول',
          summary: 'ملف PDF تلخيصي للدرس.',
          fileUrl: `generated://${newId}-1`,
          contentText: 'محتوى الدرس الأول...',
        },
      ],
      quiz: [
        {
          id: `${newId}-q1`,
          videoId: firstVideoId,
          question: 'سؤال تقويمي حول الدرس الأول:',
          options: ['الإجابة الصحيحة', 'خيار ثانٍ', 'خيار ثالث', 'خيار رابع'],
          correctIndex: 0,
        },
      ],
    };

    setDraftCourses((prev) => [...prev, newCourse]);
    setSelectedCourseId(newId);
    setSelectedQuizVideoId(firstVideoId);
    await handleSaveCourse(newCourse);
  };

  const handleDeleteCourse = async (courseId: string) => {
    setSaving(true);
    setStudioError('');
    try {
      const { error } = await supabase.from('courses').delete().eq('id', courseId);
      if (error) throw error;
      const remaining = draftCourses.filter((c) => c.id !== courseId);
      setDraftCourses(remaining);
      const nextInGrade = remaining.find((c) => c.gradeLevel === selectedGrade);
      setSelectedCourseId(nextInGrade?.id || '');
      onRefreshPlatform();
      showToast('تم حذف المادة من قاعدة البيانات.');
    } catch (err) {
      setStudioError(formatSupabaseError(err, 'تعذر حذف المادة من قاعدة البيانات.'));
    } finally {
      setSaving(false);
    }
  };

  // Save reply to a learner inquiry
  const handleSendReply = async (inquiryId: string) => {
    const replyText = (replyDrafts[inquiryId] || '').trim();
    if (!replyText) return;
    setSaving(true);
    setStudioError('');
    try {
      const { error } = await supabase
        .from('inquiries')
        .update({
          reply: replyText.slice(0, 1900),
          status: 'replied',
          updated_at: new Date().toISOString(),
        })
        .eq('id', inquiryId);
      if (error) throw error;
      await loadStudioRecords();
      showToast('تم إرسال الرد بنجاح.');
    } catch (err) {
      setStudioError(formatSupabaseError(err, 'تعذر إرسال الرد على الاستفسار.'));
    } finally {
      setSaving(false);
    }
  };

  // Save Teacher Access Code (Admin only)
  const handleSaveTeacherCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isBootstrappedAdmin || teacherAccessCode.trim().length < 4) return;
    const cleanCode = teacherAccessCode.trim();
    setSaving(true);
    setStudioError('');
    try {
      const { error } = await supabase.from('teacher_settings').upsert(
        {
          id: 'teacherAuth',
          access_code: cleanCode,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      );
      if (error) throw error;

      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (session?.access_token) {
        await fetch('/api/auth/claim-teacher-code', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({ code: cleanCode }),
        }).catch(() => {});
      }
      showToast('تم حفظ وتفعيل كود المعلم في Supabase بنجاح.');
    } catch (err) {
      setStudioError(formatSupabaseError(err, 'تعذر حفظ كود المعلم.'));
    } finally {
      setSaving(false);
    }
  };

  const filteredInquiries =
    inquiryGradeFilter === 'all'
      ? allInquiries
      : allInquiries.filter((i) => i.gradeLevel === inquiryGradeFilter);

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header Banner */}
      <section className="bg-white/90 backdrop-blur-sm border border-slate-200/80 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-blue-700">لوحة التحكم الكاملة للمعلم · ذاكر صح</p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900">
            صفحة المعلم وإدارة المرحلة الإعدادية
          </h1>
          <p className="text-sm text-slate-600">
            تحكم في الصفحة الرئيسية، الخلفية المتحركة، ومواد الصف الأول والثاني والثالث الإعدادي (فيديوهات، ملفات PDF، اختبارات بعد كل فيديو)، والرد على الطلاب.
          </p>
        </div>

        {saveToast && (
          <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-50 border border-teal-200 text-teal-800 text-sm font-semibold">
            <CheckCircle2 className="w-4 h-4" />
            <span>{saveToast}</span>
          </div>
        )}
      </section>

      {loadingStudio && (
        <div className="bg-white/90 border border-slate-200 rounded-xl p-4 flex items-center gap-2.5 text-sm text-slate-600">
          <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
          <span>جاري تحميل بيانات لوحة المعلم من Supabase...</span>
        </div>
      )}

      {studioError && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-center gap-2.5 text-sm text-red-800"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{studioError}</span>
        </div>
      )}

      {isBootstrappedAdmin && !teacherAccessCode && activeTab !== 'settings' && (
        <div className="bg-amber-50/90 border border-amber-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-amber-950">
            <strong>تنبيه:</strong> لم تقم بتعيين كود دخول المعلمين بعد. عيّن الكود ليتمكن المعلمون من تسجيل الدخول بصفة «معلم».
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            تعيين كود المعلم الآن
          </button>
        </div>
      )}

      {/* Studio Navigation Tabs */}
      <nav className="flex flex-wrap items-center gap-2 bg-white/80 border border-slate-200 rounded-xl p-1.5">
        {[
          { id: 'homepage', label: 'الرئيسية والخلفية', icon: Layout },
          { id: 'courses', label: 'مواد الصفوف والفيديوهات و PDF', icon: BookOpen },
          { id: 'quizzes', label: 'اختبارات كل فيديو', icon: ClipboardCheck },
          { id: 'inquiries', label: `استفسارات الطلاب (${allInquiries.length})`, icon: MessageSquare },
          ...(isBootstrappedAdmin
            ? [{ id: 'settings', label: 'كود المعلم', icon: KeyRound }]
            : []),
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as StudioTab)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* TAB 1: HOMEPAGE & ANIMATED BACKGROUND */}
      {activeTab === 'homepage' && (
        <section className="bg-white/90 border border-slate-200 rounded-2xl p-6 space-y-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">اسم المنصة</label>
              <input
                type="text"
                value={draftConfig.brandName}
                onChange={(e) =>
                  setDraftConfig((p) => ({ ...p, brandName: e.target.value }))
                }
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm"
              />
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                نمط الخلفية المتحركة لجميع صفحات المنصة
              </label>
              <select
                value={draftConfig.backgroundStyle}
                onChange={(e) =>
                  setDraftConfig((p) => ({
                    ...p,
                    backgroundStyle: e.target.value as BackgroundStyle,
                  }))
                }
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-sm"
              >
                <option value="neural-waves">موجات عصبية هادئة (Neural Waves)</option>
                <option value="geometric-orbs">أشكال هندسية عائمة (Geometric Orbs)</option>
                <option value="prism-grid">شبكة المنشور المعمارية (Prism Grid)</option>
                <option value="calm-aurora">شفق هادئ متدرج (Calm Aurora)</option>
              </select>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">
                لوحة ألوان الخلفية
              </label>
              <select
                value={draftConfig.accentTheme}
                onChange={(e) =>
                  setDraftConfig((p) => ({
                    ...p,
                    accentTheme: e.target.value as AccentTheme,
                  }))
                }
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-sm"
              >
                <option value="teal-sapphire">أزرق ياقوتي وفيروزي هادئ</option>
                <option value="emerald-slate">زمردي ورمادي عصري</option>
                <option value="amber-indigo">كهرماني ونيلي ملهم</option>
                <option value="azure-gold">سماوي وذهبي دافئ</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              الشعار النصي للمنصة في الصفحة الرئيسية
            </label>
            <input
              type="text"
              value={draftConfig.heroTagline}
              onChange={(e) =>
                setDraftConfig((p) => ({ ...p, heroTagline: e.target.value }))
              }
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm"
            />
          </div>

          <div className="space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900">
              تحرير الشرائح المتحركة في الصفحة الرئيسية (5 شرائح)
            </h2>
            <div className="grid grid-cols-1 gap-5">
              {draftConfig.slides.map((slide, idx) => (
                <div
                  key={slide.id + idx}
                  className="p-5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-4"
                >
                  <div className="text-xs font-bold text-teal-700">الشريحة {idx + 1}</div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700">العنوان الرئيسي</label>
                      <input
                        type="text"
                        value={slide.title}
                        onChange={(e) => {
                          const slides = [...draftConfig.slides];
                          slides[idx] = { ...slide, title: e.target.value };
                          setDraftConfig((p) => ({ ...p, slides }));
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700">العنوان الفرعي</label>
                      <input
                        type="text"
                        value={slide.subtitle}
                        onChange={(e) => {
                          const slides = [...draftConfig.slides];
                          slides[idx] = { ...slide, subtitle: e.target.value };
                          setDraftConfig((p) => ({ ...p, slides }));
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-700">النص التعريفي</label>
                    <textarea
                      rows={2}
                      value={slide.description}
                      onChange={(e) => {
                        const slides = [...draftConfig.slides];
                        slides[idx] = { ...slide, description: e.target.value };
                        setDraftConfig((p) => ({ ...p, slides }));
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700">رابط الصورة</label>
                      <input
                        type="text"
                        dir="ltr"
                        value={slide.imageUrl}
                        onChange={(e) => {
                          const slides = [...draftConfig.slides];
                          slides[idx] = { ...slide, imageUrl: e.target.value };
                          setDraftConfig((p) => ({ ...p, slides }));
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-right"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-slate-700">
                        أو رفع صورة جديدة للشريحة
                      </label>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          try {
                            const url = await uploadAssetFile(file);
                            const slides = [...draftConfig.slides];
                            slides[idx] = { ...slide, imageUrl: url };
                            setDraftConfig((p) => ({ ...p, slides }));
                            showToast('تم رفع صورة الشريحة بنجاح.');
                          } catch (err) {
                            showToast(err instanceof Error ? err.message : 'فشل رفع الصورة');
                          }
                        }}
                        className="w-full text-xs text-slate-600 file:ml-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-900 file:text-white"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={handleSavePlatformConfig}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'جاري الحفظ...' : 'حفظ التغييرات على الصفحة الرئيسية والخلفية'}</span>
          </button>
        </section>
      )}

      {/* TAB 2: COURSES, TEXT, IMAGES, VIDEOS, PDFs (PER GRADE) */}
      {activeTab === 'courses' && (
        <section className="bg-white/90 border border-slate-200 rounded-2xl p-6 space-y-6">
          {/* Grade Selector */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-slate-500 ml-2">اختر الصف الدراسي:</span>
              {(['1', '2', '3'] as GradeLevel[]).map((grade) => (
                <button
                  key={grade}
                  type="button"
                  onClick={() => handleSelectGrade(grade)}
                  className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer transition-colors ${
                    selectedGrade === grade
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {GRADE_LABELS[grade]}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={handleSyncAllCoursesToSupabase}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold cursor-pointer"
              >
                <Database className="w-4 h-4 text-teal-700" />
                <span>مزامنة جميع المواد لـ Supabase</span>
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={handleAddNewCourseForGrade}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة مادة جديدة لـ {GRADE_LABELS[selectedGrade]}</span>
              </button>
            </div>
          </div>

          {/* Course selector within selected grade */}
          <div className="flex flex-wrap items-center gap-2">
            {gradeCourses.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setSelectedCourseId(c.id);
                  setSelectedQuizVideoId(c.videos[0]?.id || '');
                }}
                className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer ${
                  selectedCourse?.id === c.id
                    ? 'bg-teal-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {c.subjectName}
              </button>
            ))}
          </div>

          {selectedCourse && (
            <div className="space-y-6 pt-2">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">اسم المادة</label>
                  <input
                    type="text"
                    value={selectedCourse.subjectName}
                    onChange={(e) =>
                      updateSelectedCourse((c) => ({ ...c, subjectName: e.target.value }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">عنوان المادة الكامل</label>
                  <input
                    type="text"
                    value={selectedCourse.title}
                    onChange={(e) =>
                      updateSelectedCourse((c) => ({ ...c, title: e.target.value }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">وصف مختصر</label>
                  <input
                    type="text"
                    value={selectedCourse.shortDesc}
                    onChange={(e) =>
                      updateSelectedCourse((c) => ({ ...c, shortDesc: e.target.value }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">التفاصيل الكاملة للمادة</label>
                <textarea
                  rows={3}
                  value={selectedCourse.fullDetails}
                  onChange={(e) =>
                    updateSelectedCourse((c) => ({ ...c, fullDetails: e.target.value }))
                  }
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    صورة المادة المتحركة (رابط)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={selectedCourse.imageUrl}
                    onChange={(e) =>
                      updateSelectedCourse((c) => ({ ...c, imageUrl: e.target.value }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-xs text-right"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700">
                    أو رفع صورة جديدة للمادة
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      try {
                        const url = await uploadAssetFile(file);
                        updateSelectedCourse((c) => ({ ...c, imageUrl: url }));
                        showToast('تم رفع صورة المادة بنجاح.');
                      } catch (err) {
                        showToast(err instanceof Error ? err.message : 'فشل رفع الصورة');
                      }
                    }}
                    className="w-full text-xs file:ml-2 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-slate-900 file:text-white"
                  />
                </div>
              </div>

              {/* Videos Manager */}
              <div className="pt-4 border-t border-slate-200 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    فيديوهات الشرح ({selectedCourse.videos.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      updateSelectedCourse((c) => ({
                        ...c,
                        videos: [
                          ...c.videos,
                          {
                            id: `${c.id}-v-${Date.now()}`,
                            title: `الدرس ${c.videos.length + 1}: عنوان الدرس الجديد`,
                            description: 'وصف محتوى الفيديو التعليمي.',
                            url: `builtin://${c.id}-${c.videos.length + 1}`,
                            durationLabel: '06:00',
                            keyPoints: ['نقطة تعليمية مهمة'],
                          },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة فيديو جديد</span>
                  </button>
                </div>

                <div className="space-y-4">
                  {selectedCourse.videos.map((vid, vIdx) => (
                    <div
                      key={vid.id}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-teal-700">فيديو {vIdx + 1}</span>
                        <button
                          type="button"
                          onClick={() =>
                            updateSelectedCourse((c) => ({
                              ...c,
                              videos: c.videos.filter((_, i) => i !== vIdx),
                              quiz: c.quiz.filter((q) => q.videoId !== vid.id),
                            }))
                          }
                          className="text-xs text-red-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <input
                          type="text"
                          value={vid.title}
                          onChange={(e) =>
                            updateSelectedCourse((c) => ({
                              ...c,
                              videos: c.videos.map((v, i) =>
                                i === vIdx ? { ...v, title: e.target.value } : v
                              ),
                            }))
                          }
                          placeholder="عنوان الفيديو"
                          className="md:col-span-2 px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                        />
                        <input
                          type="text"
                          value={vid.durationLabel}
                          onChange={(e) =>
                            updateSelectedCourse((c) => ({
                              ...c,
                              videos: c.videos.map((v, i) =>
                                i === vIdx ? { ...v, durationLabel: e.target.value } : v
                              ),
                            }))
                          }
                          placeholder="المدة مثل 07:30"
                          className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                        />
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
                        <input
                          type="text"
                          dir="ltr"
                          value={vid.url}
                          onChange={(e) =>
                            updateSelectedCourse((c) => ({
                              ...c,
                              videos: c.videos.map((v, i) =>
                                i === vIdx ? { ...v, url: e.target.value } : v
                              ),
                            }))
                          }
                          placeholder="رابط فيديو MP4 أو YouTube"
                          className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-right"
                        />
                        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                          <Upload className="w-4 h-4 text-teal-700" />
                          <span>رفع ملف فيديو (MP4 / WebM):</span>
                          <input
                            type="file"
                            accept="video/mp4,video/webm,video/quicktime"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              try {
                                const url = await uploadAssetFile(file);
                                updateSelectedCourse((c) => ({
                                  ...c,
                                  videos: c.videos.map((v, i) =>
                                    i === vIdx ? { ...v, url } : v
                                  ),
                                }));
                                showToast('تم رفع ملف الفيديو بنجاح.');
                              } catch (err) {
                                showToast(err instanceof Error ? err.message : 'فشل رفع الفيديو');
                              }
                            }}
                            className="text-xs"
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* PDFs Manager */}
              <div className="pt-4 border-t border-slate-200 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    ملفات PDF للدروس ({selectedCourse.pdfs.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      updateSelectedCourse((c) => ({
                        ...c,
                        pdfs: [
                          ...c.pdfs,
                          {
                            id: `${c.id}-pdf-${Date.now()}`,
                            lessonNumber: `الدرس ${c.pdfs.length + 1}`,
                            title: 'ملخص درس جديد',
                            summary: 'ملخص تطبيقي للدرس.',
                            fileUrl: `generated://${c.id}-${c.pdfs.length + 1}`,
                            contentText: 'محتوى الدرس المرجعي...',
                          },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة ملف PDF</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {selectedCourse.pdfs.map((pdf, pIdx) => (
                    <div
                      key={pdf.id}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-blue-700">{pdf.lessonNumber}</span>
                        <button
                          type="button"
                          onClick={() =>
                            updateSelectedCourse((c) => ({
                              ...c,
                              pdfs: c.pdfs.filter((_, i) => i !== pIdx),
                            }))
                          }
                          className="text-xs text-red-600 hover:underline cursor-pointer"
                        >
                          حذف
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <input
                          type="text"
                          value={pdf.lessonNumber}
                          onChange={(e) =>
                            updateSelectedCourse((c) => ({
                              ...c,
                              pdfs: c.pdfs.map((item, i) =>
                                i === pIdx ? { ...item, lessonNumber: e.target.value } : item
                              ),
                            }))
                          }
                          placeholder="رقم الدرس (مثل الدرس الأول)"
                          className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                        />
                        <input
                          type="text"
                          value={pdf.title}
                          onChange={(e) =>
                            updateSelectedCourse((c) => ({
                              ...c,
                              pdfs: c.pdfs.map((item, i) =>
                                i === pIdx ? { ...item, title: e.target.value } : item
                              ),
                            }))
                          }
                          placeholder="عنوان الملف"
                          className="px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-3">
                        <label className="text-xs font-semibold text-slate-700">
                          رفع ملف PDF حقيقي:
                        </label>
                        <input
                          type="file"
                          accept=".pdf"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            try {
                              const url = await uploadAssetFile(file);
                              updateSelectedCourse((c) => ({
                                ...c,
                                pdfs: c.pdfs.map((item, i) =>
                                  i === pIdx ? { ...item, fileUrl: url } : item
                                ),
                              }));
                              showToast('تم رفع ملف PDF بنجاح.');
                            } catch (err) {
                              showToast(err instanceof Error ? err.message : 'فشل رفع الملف');
                            }
                          }}
                          className="text-xs"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveCourse(selectedCourse)}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  <span>
                    {saving
                      ? 'جاري الحفظ...'
                      : `حفظ تعديلات ${selectedCourse.subjectName} (${GRADE_LABELS[selectedCourse.gradeLevel]})`}
                  </span>
                </button>

                {selectedCourse.id.includes('-custom-') && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleDeleteCourse(selectedCourse.id)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>حذف المادة</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 3: QUIZZES MANAGER (PER GRADE & PER VIDEO) */}
      {activeTab === 'quizzes' && (
        <section className="bg-white/90 border border-slate-200 rounded-2xl p-6 space-y-6">
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-4">
            <span className="text-xs font-bold text-slate-500 ml-2">اختر الصف الدراسي:</span>
            {(['1', '2', '3'] as GradeLevel[]).map((grade) => (
              <button
                key={grade}
                type="button"
                onClick={() => handleSelectGrade(grade)}
                className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer transition-colors ${
                  selectedGrade === grade
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {GRADE_LABELS[grade]}
              </button>
            ))}
          </div>

          {selectedCourse && (
            <>
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-4">
                <span className="text-xs font-bold text-slate-500 ml-2">المادة:</span>
                {gradeCourses.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setSelectedCourseId(c.id);
                      setSelectedQuizVideoId(c.videos[0]?.id || '');
                    }}
                    className={`px-4 py-2 rounded-lg text-sm font-semibold cursor-pointer ${
                      selectedCourse.id === c.id
                        ? 'bg-teal-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {c.subjectName}
                  </button>
                ))}
              </div>

              {/* Per-Video Quiz Selector */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-500 ml-1">اختبار الفيديو:</span>
                  {selectedCourse.videos.map((v, vIdx) => {
                    const count = selectedCourse.quiz.filter((q) => q.videoId === v.id).length;
                    const active = selectedQuizVideo?.id === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setSelectedQuizVideoId(v.id)}
                        className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                          active
                            ? 'bg-blue-700 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        فيديو {vIdx + 1}: {v.title} ({count})
                      </button>
                    );
                  })}
                </div>

                {selectedQuizVideo && (
                  <button
                    type="button"
                    onClick={() =>
                      updateSelectedCourse((c) => ({
                        ...c,
                        quiz: [
                          ...c.quiz,
                          {
                            id: `${c.id}-q-${Date.now()}`,
                            videoId: selectedQuizVideo.id,
                            question: `سؤال جديد حول ${selectedQuizVideo.title}...`,
                            options: ['الخيار الأول', 'الخيار الثاني', 'الخيار الثالث', 'الخيار الرابع'],
                            correctIndex: 0,
                          },
                        ],
                      }))
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة سؤال لهذا الفيديو</span>
                  </button>
                )}
              </div>

              {selectedQuizVideo ? (
                <div className="space-y-4">
                  <p className="text-sm font-semibold text-slate-700">
                    أسئلة اختبار: <span className="text-teal-700">{selectedQuizVideo.title}</span>
                  </p>

                  {selectedCourse.quiz.filter((q) => q.videoId === selectedQuizVideo.id).length === 0 ? (
                    <p className="text-sm text-slate-500 py-6 text-center border border-dashed border-slate-200 rounded-xl">
                      لا توجد أسئلة مضافة لهذا الفيديو بعد. اضغط «إضافة سؤال لهذا الفيديو».
                    </p>
                  ) : (
                    selectedCourse.quiz
                      .map((q, originalIdx) => ({ q, originalIdx }))
                      .filter(({ q }) => q.videoId === selectedQuizVideo.id)
                      .map(({ q, originalIdx }, localIdx) => (
                        <div
                          key={q.id}
                          className="p-5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3"
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold text-teal-700">
                              السؤال {localIdx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateSelectedCourse((c) => ({
                                  ...c,
                                  quiz: c.quiz.filter((_, i) => i !== originalIdx),
                                }))
                              }
                              className="text-xs text-red-600 hover:underline cursor-pointer"
                            >
                              حذف السؤال
                            </button>
                          </div>

                          <input
                            type="text"
                            value={q.question}
                            onChange={(e) =>
                              updateSelectedCourse((c) => ({
                                ...c,
                                quiz: c.quiz.map((item, i) =>
                                  i === originalIdx ? { ...item, question: e.target.value } : item
                                ),
                              }))
                            }
                            className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-sm font-semibold"
                          />

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {q.options.map((opt, oIdx) => (
                              <div key={oIdx} className="flex items-center gap-2">
                                <input
                                  type="radio"
                                  name={`correct-${q.id}`}
                                  checked={q.correctIndex === oIdx}
                                  onChange={() =>
                                    updateSelectedCourse((c) => ({
                                      ...c,
                                      quiz: c.quiz.map((item, i) =>
                                        i === originalIdx ? { ...item, correctIndex: oIdx } : item
                                      ),
                                    }))
                                  }
                                  title="الإجابة الصحيحة"
                                  className="accent-teal-600"
                                />
                                <input
                                  type="text"
                                  value={opt}
                                  onChange={(e) =>
                                    updateSelectedCourse((c) => ({
                                      ...c,
                                      quiz: c.quiz.map((item, i) =>
                                        i === originalIdx
                                          ? {
                                              ...item,
                                              options: item.options.map((o, oi) =>
                                                oi === oIdx ? e.target.value : o
                                              ),
                                            }
                                          : item
                                      ),
                                    }))
                                  }
                                  className="flex-1 px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm"
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      ))
                  )}
                </div>
              ) : (
                <p className="text-sm text-slate-500">أضف فيديو أولاً من تبويب مواد الصفوف.</p>
              )}

              <button
                type="button"
                disabled={saving}
                onClick={() => handleSaveCourse(selectedCourse)}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-sm cursor-pointer disabled:opacity-60"
              >
                <Save className="w-4 h-4" />
                <span>
                  حفظ أسئلة اختبار {selectedCourse.subjectName} ({GRADE_LABELS[selectedCourse.gradeLevel]})
                </span>
              </button>
            </>
          )}
        </section>
      )}

      {/* TAB 4: INQUIRIES & SUPPORT REPLIES */}
      {activeTab === 'inquiries' && (
        <section className="bg-white/90 border border-slate-200 rounded-2xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="font-display text-lg font-bold text-slate-900">
              استفسارات الطلاب وطلبات الدعم الفني
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              {(['all', '1', '2', '3'] as const).map((filterVal) => (
                <button
                  key={filterVal}
                  type="button"
                  onClick={() => setInquiryGradeFilter(filterVal)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    inquiryGradeFilter === filterVal
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {filterVal === 'all' ? 'كل الصفوف' : GRADE_LABELS[filterVal]}
                </button>
              ))}
            </div>
          </div>

          {filteredInquiries.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              لا توجد رسائل واردة حالياً.
            </p>
          ) : (
            <div className="space-y-4">
              {filteredInquiries.map((inq) => {
                const inqId = inq.id || '';
                const gradeLabel =
                  inq.gradeLevel === '1' || inq.gradeLevel === '2' || inq.gradeLevel === '3'
                    ? GRADE_LABELS[inq.gradeLevel]
                    : 'المرحلة الإعدادية';
                return (
                  <div
                    key={inqId}
                    className="p-5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <span>
                        من: <strong className="text-slate-800">{inq.senderName}</strong> ·{' '}
                        {gradeLabel} ·{' '}
                        {inq.category === 'teacher' ? 'استفسار للمعلم' : 'الدعم الفني'}
                      </span>
                      <span
                        className={
                          inq.status === 'replied'
                            ? 'text-teal-700 font-semibold'
                            : 'text-amber-700 font-semibold'
                        }
                      >
                        {inq.status === 'replied' ? 'تم الرد' : 'بانتظار الرد'}
                      </span>
                    </div>
                    <h3 className="font-bold text-slate-900 text-sm">{inq.subject}</h3>
                    <p className="text-sm text-slate-700">{inq.message}</p>

                    <div className="flex flex-col sm:flex-row gap-2 pt-2">
                      <input
                        type="text"
                        value={replyDrafts[inqId] || ''}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({ ...prev, [inqId]: e.target.value }))
                        }
                        placeholder="اكتب ردك هنا ليظهر للطالب..."
                        className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-sm"
                      />
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleSendReply(inqId)}
                        className="px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                      >
                        إرسال الرد
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 5: TEACHER ACCESS CODE SETTINGS (Admin only) */}
      {activeTab === 'settings' && isBootstrappedAdmin && (
        <section className="bg-white/90 border border-slate-200 rounded-2xl p-6 max-w-xl space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900">
            إدارة كود دخول المعلمين
          </h2>
          <p className="text-sm text-slate-600">
            حدد الكود السري الذي يدخله المعلمون عند اختيار صفة «معلم» في صفحة تسجيل الدخول للوصول إلى صفحة المعلم.
          </p>
          <form onSubmit={handleSaveTeacherCode} className="space-y-4">
            <input
              type="text"
              required
              minLength={4}
              maxLength={64}
              value={teacherAccessCode}
              onChange={(e) => setTeacherAccessCode(e.target.value)}
              placeholder="مثال: ZAKER-2026"
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm font-mono"
            />
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>حفظ كود المعلم</span>
            </button>
          </form>
        </section>
      )}
    </main>
  );
};
