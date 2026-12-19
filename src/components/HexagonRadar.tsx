import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X, Zap } from 'lucide-react';
import { BrainProfile, PlayerStats } from '../types/chess';
import { computeNextRankProgress } from '../utils/progression';

interface HexagonRadarProps {
  profile: BrainProfile;
  stats: PlayerStats;
  archetype?: string;
  onStartAxisDrill: (axisKey: string, axisLabel: string) => void;
}

const CX = 180;
const CY = 156;
const MAX_R = 100;
const RINGS = [1.0, 0.8, 0.6, 0.4, 0.2];

function vertexAt(index: number, radius: number): { x: number; y: number } {
  const angle = -Math.PI / 2 + (index * Math.PI) / 3;
  return {
    x: CX + Math.cos(angle) * radius,
    y: CY + Math.sin(angle) * radius,
  };
}

function ringPath(radius: number): string {
  return Array.from({ length: 6 }, (_, i) => {
    const p = vertexAt(i, radius);
    return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
  }).join(' ');
}

const HexagonRadarInner: React.FC<HexagonRadarProps> = ({
  profile,
  stats,
  archetype,
  onStartAxisDrill,
}) => {
  const [selectedAxisKey, setSelectedAxisKey] = useState<string | null>(null);

  const dataPoints = profile.axes.map((axis, i) => {
    const ratio = Math.max(0.14, Math.min(1, axis.score / 10));
    return vertexAt(i, MAX_R * ratio);
  });

  const polygonPoints = dataPoints
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');

  const weakestAxis = useMemo(
    () =>
      profile.axes.reduce((weakest, curr) =>
        curr.score < weakest.score ? curr : weakest
      ),
    [profile.axes]
  );

  const selectedAxis = profile.axes.find((a) => a.key === selectedAxisKey) ?? null;
  const rankProgress = useMemo(
    () => computeNextRankProgress(profile.overallScore),
    [profile.overallScore]
  );

  return (
    <div className="w-full rounded-[28px] obsidian-glass-card px-4 pt-3 pb-3.5">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2 pb-2">
        <span className="text-[10.5px] font-black uppercase tracking-[0.18em] text-white whitespace-nowrap">
          Mastery Astrolabe
        </span>
        {archetype && (
          <span className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-zinc-300 truncate">
            {archetype}
          </span>
        )}
      </div>

      {/* Main SVG Radar */}
      <div className="relative w-full max-w-[356px] mx-auto aspect-[360/308]">
        <svg viewBox="0 0 360 308" className="w-full h-full overflow-visible select-none">
          <defs>
            <radialGradient id="hex-platinum-grad" cx="50%" cy="50%" r="56%">
              <stop offset="0%" stopColor="#DFC083" stopOpacity="0.14" />
              <stop offset="68%" stopColor="#E6C98E" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#F5E6C4" stopOpacity="0.38" />
            </radialGradient>

            <linearGradient id="hex-core-dark-grad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#26231D" />
              <stop offset="55%" stopColor="#0C0C10" />
              <stop offset="100%" stopColor="#040406" />
            </linearGradient>

            <filter id="hex-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor="#DFC083" floodOpacity="0.38" />
            </filter>

            <filter id="hex-core-shadow" x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="8" stdDeviation="7" floodColor="#000000" floodOpacity="0.72" />
            </filter>
          </defs>

          {/* Outer Luminous Halo */}
          <polygon
            points={ringPath(MAX_R + 5)}
            fill="none"
            stroke="rgba(223,192,131,0.16)"
            strokeWidth="1"
          />

          {/* Alternating Obsidian Concentric Rings */}
          {RINGS.map((scale, idx) => {
            const isOuter = idx === 0;
            const fill = idx % 2 === 0 ? 'rgba(14,14,20,0.48)' : 'rgba(24,24,34,0.42)';
            return (
              <polygon
                key={scale}
                points={ringPath(MAX_R * scale)}
                fill={fill}
                stroke={isOuter ? 'rgba(255,255,255,0.14)' : `rgba(255,255,255,${(0.14 - idx * 0.02).toFixed(2)})`}
                strokeWidth={isOuter ? '1.1' : '0.8'}
              />
            );
          })}

          <polygon
            points={ringPath(MAX_R * 0.96)}
            fill="none"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="0.65"
          />

          {/* Radial Spokes + Midpoint Ticks */}
          {Array.from({ length: 6 }, (_, i) => {
            const angle = -Math.PI / 2 + (i * Math.PI) / 3;
            const outer = vertexAt(i, MAX_R);
            const mid = vertexAt(i, MAX_R * 0.5);
            const perpX = Math.cos(angle + Math.PI / 2) * 3;
            const perpY = Math.sin(angle + Math.PI / 2) * 3;
            return (
              <g key={i}>
                <line
                  x1={CX}
                  y1={CY}
                  x2={outer.x}
                  y2={outer.y}
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="0.9"
                />
                <line
                  x1={mid.x - perpX}
                  y1={mid.y - perpY}
                  x2={mid.x + perpX}
                  y2={mid.y + perpY}
                  stroke="rgba(255,255,255,0.36)"
                  strokeWidth="1.1"
                />
                <circle cx={outer.x} cy={outer.y} r="2.2" fill="#FFFFFF" />
              </g>
            );
          })}

          {/* Soft Obsidian Backdrop Under Progress Polygon */}
          <motion.polygon
            initial={false}
            animate={{ points: polygonPoints }}
            transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
            fill="none"
            stroke="#000000"
            strokeOpacity="0.65"
            strokeWidth="4.6"
            strokeLinejoin="round"
          />

          {/* Luminous Champagne-Gold Progress Polygon */}
          <motion.polygon
            initial={false}
            animate={{ points: polygonPoints }}
            transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
            fill="url(#hex-platinum-grad)"
            stroke="#E8CC92"
            strokeWidth="2.2"
            strokeLinejoin="round"
            filter="url(#hex-glow)"
          />

          {/* Interactive Vertex Nodes */}
          {dataPoints.map((pt, i) => {
            const axis = profile.axes[i];
            const isSel = selectedAxisKey === axis.key;
            return (
              <g
                key={axis.key}
                onClick={() => setSelectedAxisKey(isSel ? null : axis.key)}
                className="cursor-pointer"
              >
                <motion.circle
                  initial={false}
                  animate={{ cx: pt.x, cy: pt.y }}
                  transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                  r={isSel ? '7.5' : '5'}
                  fill="#F7EBD2"
                  stroke="#050507"
                  strokeWidth="1.6"
                />
                <motion.circle
                  initial={false}
                  animate={{ cx: pt.x, cy: pt.y }}
                  transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                  r="2.1"
                  fill="#050507"
                />
              </g>
            );
          })}

          {/* Recessed Obsidian & Platinum Core Medallion */}
          <g filter="url(#hex-core-shadow)">
            <polygon
              points={ringPath(44)}
              fill="url(#hex-core-dark-grad)"
              stroke="rgba(255,255,255,0.22)"
              strokeOpacity="1"
              strokeWidth="1.1"
              strokeLinejoin="round"
            />
            <polygon
              points={ringPath(39)}
              fill="none"
              stroke="rgba(255,255,255,0.22)"
              strokeWidth="0.8"
              strokeLinejoin="round"
            />
            <text
              x={CX}
              y={CY - 15}
              textAnchor="middle"
              className="fill-zinc-300 text-[8.5px] font-black uppercase tracking-[0.18em]"
            >
              Score
            </text>
            <text
              x={CX}
              y={CY + 7}
              textAnchor="middle"
              className="fill-white text-[22px] font-black font-mono-tabular"
            >
              {profile.overallScore.toFixed(2)}
            </text>
            <text
              x={CX}
              y={CY + 21}
              textAnchor="middle"
              className="fill-zinc-300 text-[9.5px] font-extrabold font-mono-tabular tracking-wide"
            >
              {stats.elo} ELO
            </text>
          </g>

          {/* Interactive Axis Labels & Decimal Scores */}
          {profile.axes.map((axis, i) => {
            const labelRadius = MAX_R + 26;
            const pos = vertexAt(i, labelRadius);
            const anchor =
              i === 0 || i === 3 ? 'middle' : i === 1 || i === 2 ? 'start' : 'end';
            const dyOffset = i === 0 ? -4 : i === 3 ? 8 : 0;
            const isSel = selectedAxisKey === axis.key;
            const isWeakest = weakestAxis.key === axis.key;

            return (
              <g
                key={axis.key}
                transform={`translate(${pos.x}, ${pos.y + dyOffset})`}
                onClick={() => setSelectedAxisKey(isSel ? null : axis.key)}
                className="cursor-pointer"
              >
                <rect
                  x={anchor === 'middle' ? -38 : anchor === 'start' ? -4 : -70}
                  y="-16"
                  width="76"
                  height="34"
                  rx="8"
                  fill={isSel ? 'rgba(255,255,255,0.12)' : 'transparent'}
                />
                <text
                  textAnchor={anchor}
                  y="-4"
                  className={`text-[10px] font-black uppercase tracking-[0.06em] ${
                    isSel ? 'fill-white underline' : 'fill-zinc-300'
                  }`}
                >
                  {axis.label}
                  {isWeakest && !isSel ? ' ·' : ''}
                </text>
                <text
                  textAnchor={anchor}
                  y="12"
                  className="fill-white text-[14px] font-black font-mono-tabular"
                >
                  {axis.score.toFixed(1)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Interactive Axis Inspector OR Weakest-Axis Quick Prompt */}
      <AnimatePresence mode="wait" initial={false}>
        {selectedAxis ? (
          <motion.div
            key={selectedAxis.key}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className="mt-1 pt-2.5 flex items-center justify-between gap-2.5"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-black text-white">
                  {selectedAxis.label} · {selectedAxis.score.toFixed(1)}/10.0
                </span>
              </div>
              <p className="text-[11px] font-extrabold text-zinc-300 leading-snug line-clamp-2 mt-0.5">
                {selectedAxis.description}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onStartAxisDrill(selectedAxis.key, selectedAxis.label)}
                className="px-3 py-2 rounded-xl bg-[#EAD4A5] text-[#09090B] text-[11px] font-bold flex items-center gap-1 hover:brightness-105 active:scale-95 transition-transform transition-all duration-150 whitespace-nowrap"
              >
                <Zap className="w-3 h-3" />
                <span>60s Fix</span>
              </button>
              <button
                type="button"
                aria-label="Close axis detail"
                onClick={() => setSelectedAxisKey(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-300 hover:text-white active:scale-95 transition-transform duration-150"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="focus-prompt"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
            className="mt-1 pt-2 flex items-center justify-between gap-2"
          >
            <span className="text-[11px] font-medium text-zinc-300 truncate">
              Focus: <strong className="text-[#E8CC92] font-bold">{weakestAxis.label}</strong> ({weakestAxis.score.toFixed(1)})
            </span>
            <button
              type="button"
              onClick={() => onStartAxisDrill(weakestAxis.key, weakestAxis.label)}
              className="text-[11px] font-bold text-[#E8CC92] hover:underline underline-offset-4 shrink-0 flex items-center gap-1 active:scale-95 transition-transform duration-150"
            >
              <Zap className="w-3 h-3" />
              <span>Boost {weakestAxis.label}</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Next Rank Progress Bar */}
      <div className="mt-2.5 pt-2 border-t border-black/45 space-y-1">
        <div className="flex items-center justify-between text-[10px]">
          <span className="font-bold text-zinc-300 truncate">
            {rankProgress.nextTitle
              ? `Next Rank · ${rankProgress.nextTitle}`
              : 'Max Rank · Grand Architect'}
          </span>
          <span className="font-mono-tabular font-bold text-[#EAD5A8] shrink-0">
            {rankProgress.nextTitle
              ? `+${rankProgress.pointsNeeded.toFixed(2)} pts · ${rankProgress.progressPct}%`
              : '100%'}
          </span>
        </div>
        <div className="h-[4px] w-full rounded-full bg-black/65 overflow-hidden">
          <div
            className="h-full rounded-full transition-[width] duration-300 ease-out"
            style={{
              width: `${rankProgress.progressPct}%`,
              background: 'linear-gradient(90deg, #DFC083 0%, #F7E8C3 100%)',
            }}
          />
        </div>
      </div>
    </div>
  );
};

export const HexagonRadar = React.memo(HexagonRadarInner);
