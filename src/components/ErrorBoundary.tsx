import React from 'react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message || 'حدث خطأ غير متوقع.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#F6F8FB]">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-4">
            <h1 className="font-display text-xl font-bold text-slate-900">
              حدث خطأ في عرض الصفحة
            </h1>
            <p className="text-sm text-slate-600 break-words">
              يرجى تحديث الصفحة أو التأكد من تسجيل الدخول بصلاحيات مناسبة.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-semibold cursor-pointer"
            >
              تحديث المنصة
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
