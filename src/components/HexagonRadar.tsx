import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Zap } from 'lucide-react';
import { BrainProfile, PlayerStats } from '../types/chess';

interface HexagonRadarProps {
  profile: BrainProfile;
  stats: PlayerStats;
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

export const HexagonRadar: React.FC<HexagonRadarProps> = ({
  profile,
  stats,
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

  return (
    <div className="w-full rounded-[28px] bg-white/88 border border-black/25 px-4 pt-3 pb-3.5 shadow-[0_24px_54px_-14px_rgba(0,0,0,0.34)]">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-black/10">
        <span className="text-[10.5px] font-extrabold uppercase tracking-[0.16em] text-black whitespace-nowrap">
          Skill Geometry
        </span>
      </div>

      {/* Main SVG Radar */}
      <div className="relative w-full max-w-[356px] mx-auto aspect-[360/308]">
        <svg viewBox="0 0 360 308" className="w-full h-full overflow-visible select-none">
          <defs>
            <radialGradient id="hex-obsidian-grad" cx="50%" cy="50%" r="54%">
              <stop offset="0%" stopColor="#000000" stopOpacity="0.14" />
              <stop offset="68%" stopColor="#000000" stopOpacity="0.30" />
              <stop offset="100%" stopColor="#000000" stopOpacity="0.46" />
            </radialGradient>

            <linearGradient id="hex-core-grad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#1C1C22" />
              <stop offset="55%" stopColor="#050507" />
              <stop offset="100%" stopColor="#000000" />
            </linearGradient>

            <filter id="hex-core-shadow" x="-30%" y="-30%" width="160%" height="160%">
              <feDropShadow dx="0" dy="8" stdDeviation="6" floodColor="#000000" floodOpacity="0.28" />
            </filter>
          </defs>

          {/* Outer Bevel Halo */}
          <polygon
            points={ringPath(MAX_R + 4.5)}
            fill="none"
            stroke="rgba(0,0,0,0.08)"
            strokeWidth="1"
          />

          {/* Alternating Monochrome Concentric Rings */}
          {RINGS.map((scale, idx) => {
            const isOuter = idx === 0;
            const fill = idx % 2 === 0 ? 'rgba(255,255,255,0.86)' : 'rgba(238,238,244,0.86)';
            return (
              <polygon
                key={scale}
                points={ringPath(MAX_R * scale)}
                fill={fill}
                stroke={isOuter ? '#000000' : `rgba(0,0,0,${(0.16 - idx * 0.02).toFixed(2)})`}
                strokeWidth={isOuter ? '2.0' : '0.9'}
              />
            );
          })}

          <polygon
            points={ringPath(MAX_R * 0.96)}
            fill="none"
            stroke="rgba(0,0,0,0.14)"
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
                  stroke="rgba(0,0,0,0.15)"
                  strokeWidth="0.95"
                />
                <line
                  x1={mid.x - perpX}
                  y1={mid.y - perpY}
                  x2={mid.x + perpX}
                  y2={mid.y + perpY}
                  stroke="rgba(0,0,0,0.32)"
                  strokeWidth="1.1"
                />
                <circle cx={outer.x} cy={outer.y} r="2.2" fill="#000000" />
              </g>
            );
          })}

          {/* White Halo Behind Progress Polygon */}
          <motion.polygon
            initial={false}
            animate={{ points: polygonPoints }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity="0.68"
            strokeWidth="4.2"
            strokeLinejoin="round"
          />

          {/* Obsidian Progress Polygon */}
          <motion.polygon
            initial={false}
            animate={{ points: polygonPoints }}
            transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
            fill="url(#hex-obsidian-grad)"
            stroke="#000000"
            strokeWidth="2.4"
            strokeLinejoin="round"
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
                  transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                  r={isSel ? '7' : '4.8'}
                  fill="#000000"
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
                <motion.circle
                  initial={false}
                  animate={{ cx: pt.x, cy: pt.y }}
                  transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                  r="2.1"
                  fill="#FFFFFF"
                />
              </g>
            );
          })}

          {/* Pure Jet-Black Hexagonal Core Medallion */}
          <g filter="url(#hex-core-shadow)">
            <polygon
              points={ringPath(43)}
              fill="url(#hex-core-grad)"
              stroke="#000000"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <polygon
              points={ringPath(38.5)}
              fill="none"
              stroke="rgba(255,255,255,0.32)"
              strokeWidth="0.9"
              strokeLinejoin="round"
            />
            <text
              x={CX}
              y={CY - 15}
              textAnchor="middle"
              className="fill-zinc-400 text-[8.5px] font-extrabold uppercase tracking-[0.18em]"
            >
              Brain
            </text>
            <text
              x={CX}
              y={CY + 7}
              textAnchor="middle"
              className="fill-white text-[22px] font-extrabold font-mono-tabular"
            >
              {profile.overallScore.toFixed(2)}
            </text>
            <text
              x={CX}
              y={CY + 21}
              textAnchor="middle"
              className="fill-zinc-300 text-[9.5px] font-bold font-mono-tabular tracking-wide"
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
                  fill={isSel ? 'rgba(0,0,0,0.06)' : 'transparent'}
                />
                <text
                  textAnchor={anchor}
                  y="-4"
                  className={`text-[10px] font-extrabold uppercase tracking-[0.06em] ${
                    isSel ? 'fill-black underline' : 'fill-zinc-600'
                  }`}
                >
                  {axis.label}
                  {isWeakest && !isSel ? ' ·' : ''}
                </text>
                <text
                  textAnchor={anchor}
                  y="12"
                  className="fill-black text-[14px] font-extrabold font-mono-tabular"
                >
                  {axis.score.toFixed(1)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Interactive Axis Inspector OR Weakest-Axis Quick Prompt */}
      <AnimatePresence mode="wait">
        {selectedAxis ? (
          <motion.div
            key={selectedAxis.key}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
            className="mt-1 pt-2.5 border-t border-black/10 flex items-center justify-between gap-2.5"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-extrabold text-black">
                  {selectedAxis.label} · {selectedAxis.score.toFixed(1)}/10.0
                </span>
              </div>
              <p className="text-[11px] font-medium text-zinc-600 leading-snug line-clamp-2 mt-0.5">
                {selectedAxis.description}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => onStartAxisDrill(selectedAxis.key, selectedAxis.label)}
                className="px-3 py-2 rounded-xl bg-black text-white text-[11px] font-bold flex items-center gap-1 hover:bg-zinc-800 transition-colors whitespace-nowrap"
              >
                <Zap className="w-3 h-3" />
                <span>60s Fix</span>
              </button>
              <button
                type="button"
                aria-label="Close axis detail"
                onClick={() => setSelectedAxisKey(null)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-500 hover:text-black"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </motion.div>
        ) : (
          <div className="mt-1 pt-2 border-t border-black/10 flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-zinc-600 truncate">
              Tap any axis · Focus: <strong className="text-black">{weakestAxis.label}</strong> ({weakestAxis.score.toFixed(1)})
            </span>
            <button
              type="button"
              onClick={() => onStartAxisDrill(weakestAxis.key, weakestAxis.label)}
              className="text-[11px] font-extrabold text-black hover:underline underline-offset-4 shrink-0 flex items-center gap-1"
            >
              <Zap className="w-3 h-3" />
              <span>Boost {weakestAxis.label}</span>
            </button>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
