import React, { useMemo } from 'react';
import type { SeasonalTheme } from '../types/manifest';

interface Props {
  theme: SeasonalTheme;
}

export const SeasonalAmbient: React.FC<Props> = ({ theme }) => {
  const particles = useMemo(() => {
    if (theme !== 'christmas' && theme !== 'halloween') return [];
    return Array.from({ length: 18 }, (_, i) => ({
      id: i,
      left: `${(i * 19 + 7) % 98}%`,
      size: theme === 'christmas' ? 3 + (i % 4) : 2 + (i % 3),
      duration: `${14 + (i % 9) * 2}s`,
      delay: `${-(i * 1.7)}s`,
    }));
  }, [theme]);

  if (theme === 'default') return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {theme === 'tournament' && (
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 50% -10%, rgba(250,204,21,0.14), transparent 52%), radial-gradient(ellipse at 90% 95%, rgba(244,63,94,0.10), transparent 45%)',
          }}
        />
      )}
      {particles.map((p) => (
        <span
          key={p.id}
          className="ambient-particle absolute top-0 rounded-full"
          style={{
            left: p.left,
            width: p.size,
            height: p.size,
            backgroundColor: theme === 'christmas' ? 'rgba(224,242,254,0.55)' : 'rgba(249,115,22,0.45)',
            animation: `subtle-drift ${p.duration} linear ${p.delay} infinite`,
          }}
        />
      ))}
    </div>
  );
};
