import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Award, Check, Copy, Flame, Trophy, X } from 'lucide-react';
import { LUXURY_FINISHES } from '../data/skins';
import {
  BrainProfile,
  ChessDNAProfile,
  LuxuryFinishId,
  PlayerStats,
} from '../types/chess';
import { PRESTIGE_MEDALS, getFinishThemePalette } from '../utils/progression';

interface CareerPassportModalProps {
  open: boolean;
  stats: PlayerStats;
  brainProfile: BrainProfile;
  chessDNA: ChessDNAProfile;
  luxuryFinish: LuxuryFinishId;
  onSelectFinish: (id: LuxuryFinishId) => void;
  onClose: () => void;
}

export const CareerPassportModal: React.FC<CareerPassportModalProps> = ({
  open,
  stats,
  brainProfile,
  chessDNA,
  luxuryFinish,
  onSelectFinish,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const palette = getFinishThemePalette(luxuryFinish);
  const winRate = stats.gamesPlayed > 0 ? Math.round((stats.wins / stats.gamesPlayed) * 100) : 0;
  const earnedSet = new Set(stats.medals ?? []);

  const handleCopyCard = async () => {
    const summary = [
      `SixtyFour Chess Passport`,
      `Rank: ${brainProfile.rankTitle} (${brainProfile.overallScore.toFixed(2)}/10)`,
      `ELO: ${stats.elo} (Peak ${stats.peakElo}) · Win Rate: ${winRate}% (${stats.wins}W/${stats.draws}D/${stats.losses}L)`,
      `Archetype: ${chessDNA.archetype} · Legend Match: ${chessDNA.legendName} (${chessDNA.legendSimilarity}%)`,
      `Medals: ${earnedSet.size}/${PRESTIGE_MEDALS.length} · Best Streak: ${stats.bestStreak}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="absolute inset-0 z-50 bg-black/72 backdrop-blur-[4px] flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[390px] max-h-[88dvh] overflow-y-auto no-scrollbar rounded-[28px] obsidian-glass-card p-5 space-y-4 shadow-[0_28px_70px_rgba(0,0,0,0.92)]"
            style={{
              backgroundImage: `radial-gradient(circle at 12% 10%, ${palette.glowRgba}, transparent 58%)`,
            }}
          >
            {/* Passport Header */}
            <div className="flex items-start justify-between gap-2">
              <div>
                <p
                  className="text-[9.5px] font-black uppercase tracking-[0.24em]"
                  style={{ color: palette.accent }}
                >
                  SixtyFour Passport
                </p>
                <h3 className="font-display text-2xl font-black text-white mt-0.5 leading-tight">
                  {brainProfile.rankTitle}
                </h3>
                <p className="text-[11px] font-semibold text-zinc-300 mt-0.5">
                  {chessDNA.archetype} · {chessDNA.legendName} ({chessDNA.legendSimilarity}%)
                </p>
              </div>
              <button
                type="button"
                aria-label="Close passport"
                onClick={onClose}
                className="w-9 h-9 rounded-xl bg-black/55 text-zinc-300 hover:text-white flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Key Stats Strip */}
            <div className="grid grid-cols-3 divide-x divide-black/50 py-3 rounded-2xl bg-black/55">
              <div className="text-center px-2">
                <span
                  className="block font-display text-2xl font-black leading-none"
                  style={{ color: palette.accentStrong }}
                >
                  {winRate}%
                </span>
                <span className="block text-[9px] uppercase tracking-[0.14em] text-zinc-400 font-bold mt-1">
                  Win Rate
                </span>
              </div>
              <div className="text-center px-2">
                <span className="block font-mono-tabular text-xl font-black text-white leading-none">
                  {stats.elo}
                </span>
                <span className="block text-[9px] uppercase tracking-[0.14em] text-zinc-400 font-bold mt-1.5">
                  Peak {stats.peakElo}
                </span>
              </div>
              <div className="text-center px-2">
                <span className="block font-mono-tabular text-xl font-black text-white leading-none flex items-center justify-center gap-0.5">
                  <Flame className="w-4 h-4" style={{ color: palette.accent }} />
                  {stats.bestStreak}
                </span>
                <span className="block text-[9px] uppercase tracking-[0.14em] text-zinc-400 font-bold mt-1.5">
                  Best Streak
                </span>
              </div>
            </div>

            {/* Instant Finish Theme Switcher */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-[0.16em] text-zinc-300">
                  Atelier Finish
                </span>
                <span className="text-[10px] font-bold" style={{ color: palette.accent }}>
                  {palette.label} Active
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {LUXURY_FINISHES.map((fin) => {
                  const active = luxuryFinish === fin.id;
                  return (
                    <button
                      key={fin.id}
                      type="button"
                      onClick={() => onSelectFinish(fin.id)}
                      className={`p-2 rounded-xl flex flex-col items-center gap-1.5 active:scale-95 transition-transform transition-colors ${
                        active ? 'bg-white/14 shadow-md' : 'bg-black/50 hover:bg-black/70'
                      }`}
                    >
                      <div className="flex items-center gap-0.5">
                        <span
                          className="w-3.5 h-3.5 rounded-sm"
                          style={{
                            background: `linear-gradient(135deg, ${fin.boardLightHex[0]}, ${fin.boardLightHex[1]})`,
                          }}
                        />
                        <span
                          className="w-3.5 h-3.5 rounded-sm"
                          style={{
                            background: `linear-gradient(135deg, ${fin.boardDarkHex[0]}, ${fin.boardDarkHex[1]})`,
                          }}
                        />
                      </div>
                      <span className="text-[9.5px] font-bold text-white truncate max-w-full">
                        {fin.id === 'obsidian'
                          ? 'Nero'
                          : fin.id === 'titanium'
                            ? 'Titan'
                            : fin.id === 'quartz'
                              ? 'Quartz'
                              : 'Chrome'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Prestige Medals Cabinet */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-black uppercase tracking-[0.16em] text-zinc-300 flex items-center gap-1">
                  <Award className="w-3.5 h-3.5" style={{ color: palette.accent }} />
                  <span>Prestige Medals</span>
                </span>
                <span className="text-[10.5px] font-mono-tabular font-bold text-zinc-300">
                  {earnedSet.size}/{PRESTIGE_MEDALS.length}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {PRESTIGE_MEDALS.map((medal) => {
                  const earned = earnedSet.has(medal.id);
                  return (
                    <div
                      key={medal.id}
                      className={`p-2.5 rounded-xl ${
                        earned ? 'bg-black/65' : 'bg-black/35 opacity-60'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <Trophy
                          className="w-3 h-3 shrink-0"
                          style={{ color: earned ? palette.accent : '#71717A' }}
                        />
                        <span className="text-[10.5px] font-black text-white truncate">
                          {medal.title}
                        </span>
                      </div>
                      <p className="text-[9.5px] font-medium text-zinc-300 mt-0.5 leading-snug">
                        {earned ? medal.subtitle : medal.howToEarn}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Copy Shareable Summary */}
            <button
              type="button"
              onClick={handleCopyCard}
              className="w-full h-11 rounded-2xl platinum-cta text-xs font-black flex items-center justify-center gap-2 hover:brightness-95 active:scale-[0.985] transition-transform"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Passport Copied' : 'Copy Passport Card'}</span>
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
