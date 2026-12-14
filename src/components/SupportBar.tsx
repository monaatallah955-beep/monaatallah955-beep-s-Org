import React, { useState } from 'react';
import { MessageSquare, LifeBuoy, Send, CheckCircle2, X, AlertCircle, Loader2 } from 'lucide-react';
import { formatSupabaseError, supabase } from '../lib/supabase';
import { Course, Inquiry, UserProfile } from '../types';

interface SupportBarProps {
  userProfile: UserProfile | null;
  courses: Course[];
  selectedCourseId?: string;
  myInquiries: Inquiry[];
  onInquirySent: () => void;
}

export const SupportBar: React.FC<SupportBarProps> = ({
  userProfile,
  courses,
  selectedCourseId,
  myInquiries,
  onInquirySent,
}) => {
  const [modalCategory, setModalCategory] = useState<'teacher' | 'support' | null>(null);
  const [courseId, setCourseId] = useState(selectedCourseId || courses[0]?.id || 'g1-arabic');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sentNotice, setSentNotice] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userProfile || !modalCategory) return;
    if (!subject.trim() || !message.trim()) return;

    setSubmitting(true);
    setSubmitError('');
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        throw new Error('يرجى تسجيل الدخول أولاً لإرسال رسالتك.');
      }

      const { error } = await supabase.from('inquiries').insert({
        user_id: user.id,
        sender_name: userProfile.displayName,
        grade_level: userProfile.grade || '1',
        category: modalCategory,
        course_id: modalCategory === 'teacher' ? courseId : 'general',
        subject: subject.trim().slice(0, 160),
        message: message.trim().slice(0, 2000),
        reply: '',
        status: 'open',
      });

      if (error) throw error;

      setSubject('');
      setMessage('');
      setSentNotice(true);
      onInquirySent();
      setTimeout(() => {
        setSentNotice(false);
        setModalCategory(null);
      }, 1500);
    } catch (err) {
      setSubmitError(formatSupabaseError(err, 'تعذر إرسال رسالتك إلى المعلم.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mt-12 pt-8 border-t border-slate-200/80 space-y-6">
      {/* Stacked bottom action buttons: Contact Teacher then Support underneath */}
      <div className="max-w-md mx-auto flex flex-col gap-3">
        <button
          type="button"
          onClick={() => {
            setCourseId(selectedCourseId || courses[0]?.id || 'g1-arabic');
            setSubmitError('');
            setModalCategory('teacher');
          }}
          className="w-full flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm transition-colors cursor-pointer"
        >
          <MessageSquare className="w-4 h-4" />
          <span>التواصل مع المعلم</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSubmitError('');
            setModalCategory('support');
          }}
          className="w-full flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold text-sm transition-colors cursor-pointer"
        >
          <LifeBuoy className="w-4 h-4 text-teal-700" />
          <span>الدعم الفني والمساعدة</span>
        </button>
      </div>

      {/* Learner Inquiries & Teacher Replies History */}
      {myInquiries.length > 0 && (
        <div className="bg-white/85 border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="font-display text-base font-bold text-slate-900">
            رسائلك وردود المعلم والدعم
          </h3>
          <div className="divide-y divide-slate-100">
            {myInquiries.map((item) => (
              <div key={item.id} className="py-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span>
                    {item.category === 'teacher' ? 'استفسار للمعلم' : 'الدعم الفني'} · {item.subject}
                  </span>
                  <span className={item.status === 'replied' ? 'text-teal-700 font-semibold' : 'text-amber-700'}>
                    {item.status === 'replied' ? 'تم الرد' : 'قيد المراجعة'}
                  </span>
                </div>
                <p className="text-sm text-slate-700">{item.message}</p>
                {item.reply && (
                  <div className="mt-2 p-3 rounded-lg bg-teal-50/70 border border-teal-100 text-sm text-teal-950">
                    <span className="font-semibold">رد المعلم: </span>
                    {item.reply}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal Form */}
      {modalCategory && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {modalCategory === 'teacher' ? 'إرسال استفسار إلى المعلم' : 'الدعم الفني والمساعدة'}
              </h3>
              <button
                type="button"
                aria-label="إغلاق"
                onClick={() => setModalCategory(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {sentNotice ? (
              <div className="py-8 text-center space-y-2 text-teal-700">
                <CheckCircle2 className="w-10 h-10 mx-auto" />
                <p className="font-semibold">تم إرسال رسالتك بنجاح! سيصلك الرد في المنصة قريباً.</p>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                {submitError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-800 flex items-center gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                    <span>{submitError}</span>
                  </div>
                )}

                {modalCategory === 'teacher' && (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      المادة المرتبطة بالسؤال
                    </label>
                    <select
                      value={courseId}
                      onChange={(e) => setCourseId(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500"
                    >
                      {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    عنوان الرسالة
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={150}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder={
                      modalCategory === 'teacher'
                        ? 'مثال: استفسار حول الدرس الثاني في النحو أو الرياضيات'
                        : 'مثال: مساعدة في تشغيل الفيديو أو فتح الاختبار'
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    تفاصيل الرسالة
                  </label>
                  <textarea
                    required
                    rows={4}
                    maxLength={1800}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="اكتب استفسارك أو طلب المساعدة بوضوح..."
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalCategory(null)}
                    className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    إلغاء
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>{submitting ? 'جاري الإرسال...' : 'إرسال الرسالة'}</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
