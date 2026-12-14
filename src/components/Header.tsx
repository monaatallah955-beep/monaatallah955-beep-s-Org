import React from 'react';
import { Trophy, LogOut, LogIn } from 'lucide-react';
import { LeaderboardEntry, UserProfile } from '../types';

export type AppView = 'home' | 'login' | 'courses' | 'course-detail' | 'developer';

interface HeaderProps {
  brandName: string;
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  userProfile: UserProfile | null;
  isTeacher: boolean;
  onLogout: () => void;
  topThree: LeaderboardEntry[];
  overallPercent: number | null;
}

export const Header: React.FC<HeaderProps> = ({
  brandName,
  currentView,
  onNavigate,
  userProfile,
  isTeacher,
  onLogout,
  topThree,
  overallPercent,
}) => {
  return (
    <div className="sticky top-0 z-40 bg-white/85 backdrop-blur-md border-b border-slate-200/80">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Brand wordmark only */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="font-display text-2xl font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-teal-600 rounded"
        >
          {brandName || 'ذاكر صح'}
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              currentView === 'home'
                ? 'text-teal-700 border-teal-600 font-semibold'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            الرئيسية
          </button>

          <button
            type="button"
            onClick={() => onNavigate(userProfile ? 'courses' : 'login')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              currentView === 'courses' || currentView === 'course-detail'
                ? 'text-teal-700 border-teal-600 font-semibold'
                : 'border-transparent hover:text-slate-900'
            }`}
          >
            ذاكر صح
          </button>

          {isTeacher && (
            <button
              type="button"
              onClick={() => onNavigate('developer')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                currentView === 'developer'
                  ? 'text-teal-700 border-teal-600 font-semibold'
                  : 'border-transparent hover:text-slate-900'
              }`}
            >
              صفحة المعلم
            </button>
          )}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          {userProfile ? (
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span className="max-w-[140px] truncate">{userProfile.displayName}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>تسجيل الدخول</span>
            </button>
          )}
        </div>
      </header>

      {/* Top Leaderboard Bar (Top 3 Names Only) & Overall Video Completion */}
      <div className="bg-slate-50/90 border-t border-slate-200/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-4 text-xs sm:text-sm">
          <div className="flex items-center gap-3 flex-wrap">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 whitespace-nowrap shrink-0">
              <Trophy className="w-4 h-4 text-amber-500" />
              لوحة المتصدرين:
            </span>
            {topThree.length > 0 ? (
              <div className="flex items-center gap-2 text-slate-700 flex-wrap">
                {topThree.slice(0, 3).map((entry, index) => (
                  <React.Fragment key={entry.uid}>
                    {index > 0 && <span aria-hidden="true" className="text-slate-300">·</span>}
                    <span className="font-medium text-slate-800">
                      {index === 0 ? '١.' : index === 1 ? '٢.' : '٣.'} {entry.displayName}
                    </span>
                  </React.Fragment>
                ))}
              </div>
            ) : (
              <span className="text-slate-500">لم تُسجل أسماء بعد — كن أول المتصدرين</span>
            )}
          </div>

          <div className="flex items-center gap-4">
            {/* Mobile quick links */}
            <div className="flex md:hidden items-center gap-3 text-xs font-medium">
              <button
                type="button"
                onClick={() => onNavigate(userProfile ? 'courses' : 'login')}
                className="text-teal-700 hover:underline whitespace-nowrap"
              >
                ذاكر صح
              </button>
              {isTeacher && (
                <button
                  type="button"
                  onClick={() => onNavigate('developer')}
                  className="text-blue-700 hover:underline whitespace-nowrap"
                >
                  صفحة المعلم
                </button>
              )}
            </div>

            {overallPercent !== null && (
              <div className="flex items-center gap-2 text-slate-700 whitespace-nowrap shrink-0">
                <span>الإنجاز الكلي في الدورات:</span>
                <span className="font-mono font-semibold text-teal-700 tabular-nums">
                  {overallPercent}%
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
