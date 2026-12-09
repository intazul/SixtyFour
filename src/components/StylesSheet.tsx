import React, { useState } from 'react';
import { ArrowLeft, Lock, Check } from 'lucide-react';
import { LUXURY_FINISHES } from '../data/skins';
import {
  AppSettings,
  CameraPreset,
  PieceStyleId,
  PlayerStats,
  VisualMode,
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
    <div className="flex flex-col h-full overflow-hidden bg-white/68">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-white/95 border-b border-black/15 shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 text-xs font-bold text-zinc-700 hover:text-black min-h-[36px] px-2 -ml-2 rounded-lg"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Dashboard</span>
        </button>
        <h2 className="font-display text-base font-extrabold text-black">Settings & Finishes</h2>
        <div className="w-16" />
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar px-4 py-4 space-y-5">
        {/* Skill-Locked Luxury Finishes */}
        <div className="space-y-2.5">
          <div>
            <h3 className="text-xs font-extrabold text-black">Skill-Locked Luxury Finishes</h3>
            <p className="text-[11px] font-semibold text-zinc-600 mt-0.5">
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
                  className={`p-3 rounded-2xl border text-left transition-all flex flex-col justify-between gap-2 ${
                    active
                      ? 'bg-black text-white border-black shadow-md'
                      : unlocked
                        ? 'bg-white text-black border-black/12 hover:border-black/35'
                        : 'bg-[#ECECF0] text-zinc-500 border-black/8 opacity-85 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold truncate">{fin.name}</span>
                    {active ? (
                      <Check className="w-3.5 h-3.5 shrink-0" />
                    ) : !unlocked ? (
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                    ) : null}
                  </div>

                  {/* Finish Swatch Preview */}
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-5 h-5 rounded-md border border-black/20"
                      style={{
                        background: `linear-gradient(135deg, ${fin.whitePieceStops[0]}, ${fin.whitePieceStops[2]})`,
                      }}
                    />
                    <span
                      className="w-5 h-5 rounded-md border border-white/25"
                      style={{
                        background: `linear-gradient(135deg, ${fin.blackPieceStops[0]}, ${fin.blackPieceStops[2]})`,
                      }}
                    />
                    <span className={`text-[10px] font-mono-tabular truncate ${active ? 'text-zinc-300' : 'text-zinc-500'}`}>
                      {unlocked ? 'Ready' : 'Locked'}
                    </span>
                  </div>

                  <p className={`text-[10px] leading-snug ${active ? 'text-zinc-300' : 'text-zinc-500'}`}>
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
            <h3 className="text-xs font-semibold text-black">Metallic Piece Styles</h3>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              Applies across both 2D and 3D marble boards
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
                  className={`w-full p-3.5 rounded-2xl border text-left transition-all ${
                    active
                      ? 'bg-white border-black ring-[1.5px] ring-black shadow-md'
                      : 'bg-white border-black/12 hover:border-black/35'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2.5">
                    <div>
                      <p className="text-xs font-semibold text-black">{style.name}</p>
                      <p className="text-[11px] text-zinc-500">{style.subtitle}</p>
                    </div>
                    <span className="text-[11px] font-mono-tabular font-medium text-black">
                      {active ? 'Active' : 'Select'}
                    </span>
                  </div>

                  {/* Live Mini Board Preview Strip */}
                  <div className="grid grid-cols-6 gap-1 p-1.5 rounded-xl bg-[#EFEFF2] border border-black/8">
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

        {/* Default Visual Dimension & 3D Camera */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold text-black">Board Presentation</p>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { id: '2d', label: '2D Minimal Marble' },
                { id: '3d', label: '3D Spatial Studio' },
              ] as { id: VisualMode; label: string }[]
            ).map((vm) => (
              <button
                key={vm.id}
                type="button"
                onClick={() => onUpdateSettings({ visualMode: vm.id })}
                className={`h-10 rounded-xl border text-xs font-medium transition-colors ${
                  settings.visualMode === vm.id
                    ? 'bg-black text-white border-black'
                    : 'bg-white text-black border-black/12 hover:border-black/35'
                }`}
              >
                {vm.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'classic', label: 'Classic' },
                { id: 'low', label: 'Low Angle' },
                { id: 'overhead', label: 'Overhead' },
              ] as { id: CameraPreset; label: string }[]
            ).map((cam) => (
              <button
                key={cam.id}
                type="button"
                onClick={() => onUpdateSettings({ cameraPreset: cam.id })}
                className={`h-10 rounded-xl border text-xs font-medium transition-colors ${
                  settings.cameraPreset === cam.id
                    ? 'bg-black text-white border-black'
                    : 'bg-white text-black border-black/12 hover:border-black/35'
                }`}
              >
                {cam.label}
              </button>
            ))}
          </div>
        </div>

        {/* Tactile & Teaching Preferences */}
        <div className="luxury-card rounded-2xl divide-y divide-black/6">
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
                  <p className="text-xs font-medium text-black">{item.title}</p>
                  <p className="text-[11px] text-zinc-500">{item.desc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={on}
                  onClick={() => onUpdateSettings({ [item.key]: !on })}
                  className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 ${
                    on ? 'bg-black' : 'bg-zinc-300'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                      on ? 'translate-x-5' : 'translate-x-0'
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
            <Lock className="w-4 h-4 text-black shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-semibold text-black">100% Offline & Private</p>
              <p className="text-[11px] text-zinc-500 leading-relaxed mt-0.5">
                All engine calculations, brain-score pairings, brilliancy archives, and mistake records stay locally on your device.
              </p>
            </div>
          </div>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="w-full h-10 rounded-xl border border-black/15 text-xs font-medium text-zinc-600 hover:text-black hover:border-black/35 transition-colors"
            >
              Reset Local ELO & Match History
            </button>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="h-10 rounded-xl bg-[#F2F2F5] text-xs text-black"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetAllData();
                  setConfirmReset(false);
                }}
                className="h-10 rounded-xl bg-black text-white text-xs font-medium"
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
