import React, { useState } from 'react';
import { ArrowLeft, Lock, Check } from 'lucide-react';
import { LUXURY_FINISHES } from '../data/skins';
import {
  AppSettings,
  PieceStyleId,
  PlayerStats,
} from '../types/chess';
import { ChessPiece2D } from './ChessPieces2D';

interface StylesSheetProps {
  settings: AppSettings;
  stats: PlayerStats;
  onUpdateSettings: (partial: Partial<AppSettings>) => void;
  onResetAllData: () => void;
  onBack: () => void;
}

const PIECE_STYLES: { id: PieceStyleId; name: string; subtitle: string }[] = [
  {
    id: 'staunton',
    name: 'Obsidian & Platinum',
    subtitle: 'Architectural Staunton silhouettes with brushed collars',
  },
  {
    id: 'bauhaus',
    name: 'Bauhaus Monolith',
    subtitle: 'Minimalist geometric prisms with satin metallic planes',
  },
  {
    id: 'imperial',
    name: 'Imperial Crown',
    subtitle: 'Elongated tournament forms with sculpted finials',
  },
];

export const StylesSheet: React.FC<StylesSheetProps> = ({
  settings,
  stats,
  onUpdateSettings,
  onResetAllData,
  onBack,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="flex flex-col h-full overflow-hidden bg-black/32">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 game-topbar shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 text-xs font-black text-zinc-200 hover:text-white min-h-[36px] px-2 -ml-2 rounded-lg"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Dashboard</span>
        </button>
        <h2 className="font-display text-[20px] font-black text-white">Settings</h2>
        <div className="w-16" />
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar px-4 py-4 space-y-5">
        {/* Skill-Locked Luxury Finishes */}
        <div className="space-y-2.5">
          <div>
            <h3 className="text-xs font-black uppercase tracking-[0.14em] text-white">
              Skill-Locked Luxury Finishes
            </h3>
            <p className="text-[11px] font-extrabold text-zinc-300 mt-0.5">
              Earned strictly offline by rating, puzzles, and Gauntlet mastery
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            {LUXURY_FINISHES.map((fin) => {
              const unlocked = fin.isUnlocked(stats);
              const active = settings.luxuryFinish === fin.id;
              return (
                <button
                  key={fin.id}
                  type="button"
                  disabled={!unlocked}
                  onClick={() => unlocked && onUpdateSettings({ luxuryFinish: fin.id })}
                  className={`p-3 rounded-2xl text-left active:scale-[0.98] transition-transform transition-colors duration-150 flex flex-col justify-between gap-2 ${
                    active
                      ? 'bg-[#EAD5A8] text-[#09090B] shadow-lg'
                      : unlocked
                        ? 'obsidian-glass-card text-white hover:bg-black/75'
                        : 'bg-black/45 text-zinc-400 opacity-85 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-black truncate">{fin.name}</span>
                    {active ? (
                      <Check className="w-3.5 h-3.5 shrink-0" />
                    ) : !unlocked ? (
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                    ) : null}
                  </div>

                  {/* Finish Swatch Preview */}
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-5 h-5 rounded-md border border-black/35"
                      style={{
                        background: `linear-gradient(135deg, ${fin.whitePieceStops[0]}, ${fin.whitePieceStops[2]})`,
                      }}
                    />
                    <span
                      className="w-5 h-5 rounded-md border border-black/40"
                      style={{
                        background: `linear-gradient(135deg, ${fin.blackPieceStops[0]}, ${fin.blackPieceStops[2]})`,
                      }}
                    />
                    <span className={`text-[10px] font-mono-tabular font-black truncate ${active ? 'text-zinc-700' : 'text-zinc-300'}`}>
                      {unlocked ? 'Ready' : 'Locked'}
                    </span>
                  </div>

                  <p className={`text-[10px] font-extrabold leading-snug ${active ? 'text-zinc-700' : 'text-zinc-300'}`}>
                    {unlocked ? fin.subtitle : `${fin.requirementLabel} (${fin.progressText(stats)})`}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Piece Style Selector */}
        <div className="space-y-2.5">
          <div>
            <h3 className="text-xs font-black uppercase tracking-[0.14em] text-white">
              Metallic Piece Styles
            </h3>
            <p className="text-[11px] font-extrabold text-zinc-300 mt-0.5">
              Crafted for the luxury 2D marble tournament board
            </p>
          </div>

          <div className="space-y-2">
            {PIECE_STYLES.map((style) => {
              const active = settings.pieceStyle === style.id;
              return (
                <button
                  key={style.id}
                  type="button"
                  onClick={() => onUpdateSettings({ pieceStyle: style.id })}
                  className={`w-full p-3.5 rounded-2xl text-left active:scale-[0.985] transition-transform transition-colors duration-150 obsidian-glass-card ${
                    active
                      ? 'bg-white/10 shadow-[0_10px_28px_rgba(0,0,0,0.85)]'
                      : 'hover:bg-black/75'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2.5">
                    <div>
                      <p className="text-xs font-black text-white">{style.name}</p>
                      <p className="text-[11px] font-extrabold text-zinc-300">{style.subtitle}</p>
                    </div>
                    <span className={`text-[11px] font-mono-tabular font-black ${active ? 'text-white' : 'text-zinc-300'}`}>
                      {active ? 'Active ✓' : 'Select'}
                    </span>
                  </div>

                  {/* Live Mini Board Preview Strip */}
                  <div className="grid grid-cols-6 gap-1 p-1.5 rounded-xl bg-black/65">
                    {(['k', 'q', 'r', 'b', 'n', 'p'] as const).map((p, idx) => (
                      <div
                        key={p}
                        className={`aspect-square rounded-md p-1 flex items-center justify-center ${
                          idx % 2 === 0 ? 'marble-light-square' : 'marble-dark-square'
                        }`}
                      >
                        <ChessPiece2D
                          type={p}
                          color={idx % 2 === 0 ? 'b' : 'w'}
                          styleId={style.id}
                          luxuryFinish={settings.luxuryFinish}
                        />
                      </div>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tactile & Teaching Preferences */}
        <div className="luxury-card rounded-2xl divide-y divide-black/45">
          {(
            [
              {
                key: 'hapticsEnabled',
                title: 'Haptic Feedback',
                desc: 'Tactile vibration response on moves, captures, and brilliancies',
              },
              {
                key: 'soundEnabled',
                title: 'Marble Acoustic Audio',
                desc: 'Synthesized offline marble & metallic resonance tones',
              },
              {
                key: 'teachingEnabled',
                title: 'In-Game Teaching Coach',
                desc: 'Display live evaluation bar and move quality feedback',
              },
              {
                key: 'showCoordinates',
                title: 'Board Coordinates',
                desc: 'Show algebraic rank and file labels on 2D squares',
              },
              {
                key: 'autoQueen',
                title: 'Auto-Queen Promotion',
                desc: 'Automatically promote pawns to Queen without dialog',
              },
            ] as const
          ).map((item) => {
            const on = settings[item.key];
            return (
              <div key={item.key} className="flex items-center justify-between p-3.5 gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-black text-white">{item.title}</p>
                  <p className="text-[11px] font-extrabold text-zinc-300">{item.desc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  onClick={() => onUpdateSettings({ [item.key]: !on })}
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors duration-150 shrink-0 ${
                    on ? 'bg-[#EAD5A8]' : 'bg-black/65'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full shadow-sm transition-transform duration-150 ${
                      on ? 'bg-[#09090B] translate-x-5' : 'bg-zinc-300 translate-x-0'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>

        {/* Offline Privacy Guarantee & Data Reset */}
        <div className="luxury-card rounded-2xl p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-white shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-black text-white">100% Offline & Private</p>
              <p className="text-[11px] font-extrabold text-zinc-300 leading-relaxed mt-0.5">
                All engine calculations, brain-score pairings, brilliancy archives, and mistake records stay locally on your device.
              </p>
            </div>
          </div>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="w-full h-10 rounded-xl bg-black/55 text-xs font-black text-zinc-200 hover:text-white hover:bg-black/75 active:scale-[0.985] transition-transform transition-colors duration-150"
            >
              Reset Local ELO & Match History
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="h-10 rounded-xl bg-black/60 text-xs font-black text-white active:scale-95 transition-transform duration-150"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetAllData();
                  setConfirmReset(false);
                }}
                className="h-10 rounded-xl bg-[#EAD5A8] text-[#09090B] text-xs font-bold active:scale-95 transition-transform duration-150"
              >
                Confirm Reset
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
