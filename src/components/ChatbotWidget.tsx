import React, { useState } from 'react';
import { Bot, Paperclip, Send, X, FileText, Image as ImageIcon, Film, Music } from 'lucide-react';
import { Course } from '../types';

interface ChatbotWidgetProps {
  courses: Course[];
}

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
  attachmentName?: string;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const ChatbotWidget: React.FC<ChatbotWidgetProps> = ({ courses }) => {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: 'مرحباً بك في منصة ذاكر صح للمرحلة الإعدادية! اسألني عن أي درس في مواد الصف الأول أو الثاني أو الثالث الإعدادي، ويمكنك أيضاً إرفاق صورة أو صوت أو فيديو أو PDF لشرحه.',
    },
  ]);
  const [input, setInput] = useState('');
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [sending, setSending] = useState(false);

  const courseContext = courses
    .map((c) => `${c.title}: ${c.shortDesc} (الدروس: ${c.videos.map((v) => v.title).join('، ')})`)
    .join('\n');

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!input.trim() && !mediaFile) || sending) return;

    const userText = input.trim();
    const attached = mediaFile;

    setMessages((prev) => [
      ...prev,
      {
        role: 'user',
        text: userText || `إرفاق ملف: ${attached?.name}`,
        attachmentName: attached?.name,
      },
    ]);
    setInput('');
    setMediaFile(null);
    setSending(true);

    try {
      let mediaPayload: { mimeType: string; base64Data: string; fileName: string } | undefined;
      if (attached) {
        if (attached.size > 12 * 1024 * 1024) {
          throw new Error('حجم الملف المرفق كبير جداً للتحليل الفوري (الحد الأقصى 12 ميجابايت).');
        }
        const base64Data = await fileToBase64(attached);
        mediaPayload = {
          mimeType: attached.type || 'application/octet-stream',
          base64Data,
          fileName: attached.name,
        };
      }

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userText,
          history: messages.slice(-6),
          courseContext,
          media: mediaPayload,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'تعذر الحصول على رد.');
      }
      setMessages((prev) => [...prev, { role: 'assistant', text: data.reply }]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: err instanceof Error ? err.message : 'حدث خطأ غير متوقع أثناء المحادثة.',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const renderFileIcon = (file: File) => {
    if (file.type.startsWith('image/')) return <ImageIcon className="w-3.5 h-3.5" />;
    if (file.type.startsWith('video/')) return <Film className="w-3.5 h-3.5" />;
    if (file.type.startsWith('audio/')) return <Music className="w-3.5 h-3.5" />;
    return <FileText className="w-3.5 h-3.5" />;
  };

  return (
    <div className="fixed bottom-5 left-5 z-50">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-2.5 px-5 py-3.5 rounded-full bg-slate-900 hover:bg-slate-800 text-white shadow-lg font-semibold text-sm transition-transform hover:scale-105 cursor-pointer"
        >
          <Bot className="w-5 h-5 text-teal-400" />
          <span>مساعد ذاكر صح الذكي</span>
        </button>
      ) : (
        <div className="w-[340px] sm:w-[400px] h-[520px] bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3.5 bg-slate-900 text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bot className="w-5 h-5 text-teal-400" />
              <span className="font-display font-bold text-sm">مساعد ذاكر صح الذكي</span>
            </div>
            <button
              type="button"
              aria-label="إغلاق المساعد"
              onClick={() => setOpen(false)}
              className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-slate-50/70">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex ${m.role === 'user' ? 'justify-start' : 'justify-end'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-teal-600 text-white rounded-br-xs'
                      : 'bg-white border border-slate-200 text-slate-800 rounded-bl-xs'
                  }`}
                >
                  {m.attachmentName && (
                    <div className="text-xs opacity-90 mb-1 font-medium">
                      مرفق: {m.attachmentName}
                    </div>
                  )}
                  {m.text}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex justify-end">
                <div className="bg-white border border-slate-200 text-slate-500 text-xs rounded-2xl px-4 py-2.5">
                  جاري التفكير وتحليل سؤالك...
                </div>
              </div>
            )}
          </div>

          {/* Selected Attachment Preview */}
          {mediaFile && (
            <div className="px-4 py-2 bg-teal-50 border-t border-teal-100 flex items-center justify-between text-xs text-teal-900">
              <span className="inline-flex items-center gap-1.5 truncate">
                {renderFileIcon(mediaFile)}
                <span className="truncate max-w-[240px]">{mediaFile.name}</span>
              </span>
              <button
                type="button"
                onClick={() => setMediaFile(null)}
                className="text-teal-700 hover:text-red-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Input Form */}
          <form onSubmit={handleSend} className="p-3 bg-white border-t border-slate-200 flex items-center gap-2">
            <label
              title="رفع صورة أو صوت أو فيديو أو PDF"
              className="p-2.5 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer shrink-0"
            >
              <Paperclip className="w-4 h-4" />
              <input
                type="file"
                accept="image/*,audio/*,video/*,application/pdf"
                onChange={(e) => setMediaFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="اسأل عن أي شئ في الكورسات..."
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
            />

            <button
              type="submit"
              disabled={sending || (!input.trim() && !mediaFile)}
              className="p-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white cursor-pointer disabled:opacity-50 shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
