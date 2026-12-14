import React from 'react';
import { AccentTheme, BackgroundStyle } from '../types';

interface AnimatedBackgroundProps {
  styleType: BackgroundStyle;
  accentTheme: AccentTheme;
}

const THEME_GLOWS: Record<AccentTheme, { primary: string; secondary: string }> = {
  'teal-sapphire': { primary: 'rgba(13, 148, 136, 0.14)', secondary: 'rgba(37, 99, 235, 0.12)' },
  'emerald-slate': { primary: 'rgba(5, 150, 105, 0.14)', secondary: 'rgba(15, 23, 42, 0.08)' },
  'amber-indigo': { primary: 'rgba(217, 119, 6, 0.13)', secondary: 'rgba(79, 70, 229, 0.11)' },
  'azure-gold': { primary: 'rgba(2, 132, 199, 0.14)', secondary: 'rgba(234, 179, 8, 0.10)' },
};

export const AnimatedBackground: React.FC<AnimatedBackgroundProps> = ({ styleType, accentTheme }) => {
  const colors = THEME_GLOWS[accentTheme] || THEME_GLOWS['teal-sapphire'];

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 -z-10 overflow-hidden pointer-events-none bg-[#F6F8FB]"
    >
      {/* Base ambient soft light orbs */}
      <div
        className="absolute -top-32 -right-24 w-[520px] h-[520px] rounded-full blur-3xl animate-float-slow"
        style={{ background: `radial-gradient(circle, ${colors.primary} 0%, transparent 70%)` }}
      />
      <div
        className="absolute -bottom-40 -left-24 w-[560px] h-[560px] rounded-full blur-3xl animate-float-reverse"
        style={{ background: `radial-gradient(circle, ${colors.secondary} 0%, transparent 70%)` }}
      />

      {styleType === 'neural-waves' && (
        <svg
          className="absolute inset-0 w-full h-full opacity-40 animate-wave-drift"
          viewBox="0 0 1440 900"
          preserveAspectRatio="none"
        >
          <path
            d="M-100,260 C240,180 480,360 820,250 C1160,140 1320,300 1560,220"
            fill="none"
            stroke="#0D9488"
            strokeOpacity="0.18"
            strokeWidth="1.5"
          />
          <path
            d="M-100,420 C300,320 560,520 900,400 C1220,290 1380,460 1560,380"
            fill="none"
            stroke="#2563EB"
            strokeOpacity="0.14"
            strokeWidth="1.5"
          />
          <path
            d="M-100,640 C260,560 620,740 960,610 C1260,500 1400,660 1560,590"
            fill="none"
            stroke="#0F172A"
            strokeOpacity="0.08"
            strokeWidth="1"
          />
          <circle cx="320" cy="240" r="4" fill="#0D9488" fillOpacity="0.3" />
          <circle cx="820" cy="250" r="5" fill="#2563EB" fillOpacity="0.28" />
          <circle cx="900" cy="400" r="4" fill="#0D9488" fillOpacity="0.25" />
          <circle cx="540" cy="630" r="4" fill="#2563EB" fillOpacity="0.22" />
        </svg>
      )}

      {styleType === 'geometric-orbs' && (
        <div className="absolute inset-0 opacity-45">
          <div className="absolute top-[18%] left-[14%] w-44 h-44 rounded-3xl border border-teal-500/20 rotate-12 animate-float-slow" />
          <div className="absolute top-[55%] right-[12%] w-60 h-60 rounded-full border border-blue-500/15 animate-float-reverse" />
          <div className="absolute bottom-[14%] left-[40%] w-32 h-32 rounded-2xl border border-slate-400/20 -rotate-6 animate-float-slow" />
        </div>
      )}

      {styleType === 'prism-grid' && (
        <div
          className="absolute inset-0 opacity-35"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(15, 23, 42, 0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(15, 23, 42, 0.04) 1px, transparent 1px)',
            backgroundSize: '64px 64px',
          }}
        />
      )}

      {styleType === 'calm-aurora' && (
        <div
          className="absolute inset-0 animate-wave-drift"
          style={{
            background:
              'radial-gradient(ellipse 80% 50% at 50% 0%, rgba(13, 148, 136, 0.10), transparent 70%), radial-gradient(ellipse 60% 45% at 20% 100%, rgba(37, 99, 235, 0.09), transparent 70%)',
          }}
        />
      )}
    </div>
  );
};
