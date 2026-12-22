import React, { useEffect } from 'react';
import { motion } from 'framer-motion';

interface Props {
  onDone: () => void;
}

export const SplashScreen: React.FC<Props> = ({ onDone }) => {
  useEffect(() => {
    const t = window.setTimeout(onDone, 1450);
    return () => window.clearTimeout(t);
  }, [onDone]);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.35, ease: 'easeOut' } }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0A0B0F]"
    >
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 44%, rgba(240,165,43,0.18), transparent 45%), radial-gradient(circle at 55% 60%, rgba(43,124,233,0.14), transparent 42%)',
        }}
      />
      <motion.div
        initial={{ scale: 0.88, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        className="relative flex flex-col items-center"
      >
        <img
          src="/fatgoats-logo.png"
          alt="FatGoats Studios"
          className="h-32 w-32 rounded-3xl object-contain drop-shadow-[0_18px_40px_rgba(240,165,43,0.28)]"
        />
        <h1 className="font-display mt-5 text-3xl font-bold tracking-tight text-white">
          FatGoats Launcher
        </h1>
        <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
          Loading catalog and checking updates
        </p>
        <div className="mt-6 h-1 w-48 overflow-hidden rounded-full bg-white/10">
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: '0%' }}
            transition={{ duration: 1.25, ease: [0.22, 1, 0.36, 1] }}
            className="h-full w-full rounded-full bg-gradient-to-r from-[#F0A52B] to-[#2B7CE9]"
          />
        </div>
      </motion.div>
    </motion.div>
  );
};
