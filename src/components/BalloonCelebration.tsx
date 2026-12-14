import React from 'react';

interface BalloonCelebrationProps {
  visible: boolean;
  onClose?: () => void;
}

const BALLOONS = [
  { left: '8%', color: '#0D9488', delay: '0s', duration: '5.2s', size: 52 },
  { left: '18%', color: '#2563EB', delay: '0.3s', duration: '5.8s', size: 46 },
  { left: '29%', color: '#D97706', delay: '0.15s', duration: '5.0s', size: 56 },
  { left: '41%', color: '#059669', delay: '0.45s', duration: '6.1s', size: 48 },
  { left: '53%', color: '#7C3AED', delay: '0.1s', duration: '5.4s', size: 54 },
  { left: '64%', color: '#0284C7', delay: '0.35s', duration: '5.9s', size: 44 },
  { left: '75%', color: '#E11D48', delay: '0.2s', duration: '5.3s', size: 50 },
  { left: '86%', color: '#F59E0B', delay: '0.4s', duration: '5.7s', size: 48 },
  { left: '24%', color: '#14B8A6', delay: '0.7s', duration: '5.5s', size: 42 },
  { left: '68%', color: '#3B82F6', delay: '0.6s', duration: '5.6s', size: 46 },
];

export const BalloonCelebration: React.FC<BalloonCelebrationProps> = ({ visible }) => {
  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-50 pointer-events-none overflow-hidden"
    >
      {BALLOONS.map((b, idx) => (
        <div
          key={idx}
          className="absolute bottom-0 animate-balloon"
          style={
            {
              left: b.left,
              animationDelay: b.delay,
              '--duration': b.duration,
            } as React.CSSProperties
          }
        >
          <svg
            width={b.size}
            height={b.size * 1.45}
            viewBox="0 0 60 88"
            fill="none"
          >
            <ellipse cx="30" cy="30" rx="24" ry="28" fill={b.color} fillOpacity="0.92" />
            <ellipse cx="22" cy="20" rx="6" ry="10" fill="#FFFFFF" fillOpacity="0.28" transform="rotate(-18 22 20)" />
            <polygon points="27,58 33,58 30,63" fill={b.color} />
            <path
              d="M30 63 Q25 72 31 78 Q35 83 28 88"
              stroke="#64748B"
              strokeWidth="1.4"
              fill="none"
            />
          </svg>
        </div>
      ))}
    </div>
  );
};
