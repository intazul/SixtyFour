import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bookmark,
  BookOpen,
  ChevronDown,
  ChevronUp,
  History,
  Play,
  Sparkles,
  Star,
  Swords,
  Target,
  Trash2,
  Trophy,
} from 'lucide-react';
import {
  BrainProfile,
  ChessDNAProfile,
  LuxuryFinishId,
  MatchRecord,
  PieceColor,
  PieceStyleId,
  PlayerStats,
  SavedGameRecord,
} from '../types/chess';
import { TRAINING_MODULES } from '../data/training';
import { GRANDMASTER_STUDIES } from '../data/grandmasters';
import { BOT_OPPONENTS } from '../data/opponents';
import { OPENING_GUIDE_LINES } from '../data/openings';
import { PRESTIGE_MEDALS } from '../utils/progression';
import { WeaknessReport } from '../utils/weaknessAnalysis';
import { Board2D } from './Board2D';
import { ChessPiece2D } from './ChessPieces2D';

interface StatsViewProps {
  stats: PlayerStats;
  brainProfile: BrainProfile;
  weaknessReport: WeaknessReport;
  chessDNA?: ChessDNAProfile;
  matches: MatchRecord[];
  savedGames: SavedGameRecord[];
  pieceStyle?: PieceStyleId;
  luxuryFinish?: LuxuryFinishId;
  onAnalyzeMatch: (match: MatchRecord, initialPly?: number) => void;
  onResumeSavedGame: (saved: SavedGameRecord) => void;
  onDeleteSavedGame: (id: string) => void;
  onStartSpecialTeaching: (lessonId?: string) => void;
  onDuelShadowClone?: () => void;
  onRescueMistake: (payload: {
    fen: string;
    playerColor: PieceColor;
    opponentName: string;
    opponentElo: number;
    mistakeSan: string;
    betterSan: string;
  }) => void;
  onBack: () => void;
}

function formatShortTimestamp(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return '';
  }
}

export const StatsView: React.FC<StatsViewProps> = ({
  stats,
  brainProfile,
  weaknessReport,
  chessDNA,
  matches,
  savedGames,
  pieceStyle = 'staunton',
  luxuryFinish = 'obsidian',
  onAnalyzeMatch,
  onResumeSavedGame,
  onDeleteSavedGame,
  onStartSpecialTeaching,
  onDuelShadowClone,
  onRescueMistake,
  onBack,
}) => {
  const [expandedMatchId, setExpandedMatchId] = useState<string | null>(null);

  const totalMatches = stats.gamesPlayed;
  const winRate = totalMatches > 0 ? Math.round((stats.wins / totalMatches) * 100) : 0;
  const drawRate = totalMatches > 0 ? Math.round((stats.draws / totalMatches) * 100) : 0;
  const lossRate = totalMatches > 0 ? Math.max(0, 100 - winRate - drawRate) : 0;

  const eloGraph = useMemo(() => {
    const pts = stats.eloHistory.slice(-20);
    if (pts.length < 2) {
      return { polyline: '0,50 100,50' };
    }
    const elos = pts.map((p) => p.elo);
    const min = Math.min(...elos) - 25;
    const max = Math.max(...elos) + 25;
    const range = Math.max(40, max - min);
    const polyline = pts
      .map((p, i) => {
        const x = (i / (pts.length - 1)) * 100;
        const y = 90 - ((p.elo - min) / range) * 80;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    return { polyline };
  }, [stats.eloHistory]);

  const totalResults = Math.max(1, stats.wins + stats.draws + stats.losses);
  const wPct = (stats.wins / totalResults) * 100;
  const dPct = (stats.draws / totalResults) * 100;
  const lPct = (stats.losses / totalResults) * 100;

  const totalDrills = TRAINING_MODULES.reduce((a, m) => a + m.lessons.length, 0);
  const masterclassesDone = stats.completedMasterclasses?.length ?? 0;
  const brilliancies = stats.brilliancies ?? [];

  const botRivalryEntries = useMemo(() => {
    const map = stats.botRivalries ?? {};
    return BOT_OPPONENTS.filter((b) => map[b.id]).map((b) => ({
      bot: b,
      record: map[b.id],
    }));
  }, [stats.botRivalries]);

  return (
    <div className="flex flex-col h-full overflow-hidden bg-black/32">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 game-topbar shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 text-xs font-black text-zinc-200 hover:text-white min-h-[36px] px-2 -ml-2 rounded-lg active:scale-95 transition-transform duration-150"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Dashboard</span>
        </button>
        <h2 className="font-display text-[23px] font-black text-white">Analytics</h2>
        <div className="w-16" />
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar px-4 py-4 space-y-4">
        {/* 1. WINNING PERCENTAGE & CAREER SCORE HERO CARD */}
        <div
          className="rounded-3xl obsidian-glass-card p-5 space-y-4 relative overflow-hidden"
          style={{
            backgroundImage:
              'radial-gradient(circle at 14% 12%, rgba(234,213,168,0.16), transparent 56%)',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[10px] uppercase tracking-[0.22em] text-[#EAD5A8] font-black block">
                Winning Percentage
              </span>
              <div className="flex items-baseline gap-2 mt-1.5">
                <span className="font-display text-6xl font-black tracking-tight text-[#F5DE9F] leading-none drop-shadow-[0_4px_18px_rgba(234,213,168,0.22)]">
                  {winRate}%
                </span>
              </div>
              <p className="text-[11px] font-extrabold text-zinc-200 mt-2">
                {totalMatches > 0
                  ? `${totalMatches} ${totalMatches === 1 ? 'Match' : 'Matches'} · ${brainProfile.rankTitle}`
                  : 'Complete a match to chart your win rate'}
              </p>
            </div>

            <div className="text-right space-y-2 shrink-0">
              <div>
                <span className="text-[9.5px] uppercase tracking-[0.14em] text-zinc-400 font-black block">
                  Rating ELO
                </span>
                <span className="text-2xl font-mono-tabular font-black text-white leading-none">
                  {stats.elo}
                </span>
              </div>
              <div>
                <span className="text-[9.5px] uppercase tracking-[0.14em] text-zinc-400 font-black block">
                  Chess Score
                </span>
                <span className="text-sm font-mono-tabular font-black text-[#EAD5A8]">
                  {brainProfile.overallScore.toFixed(2)}
                  <span className="text-zinc-400 font-bold"> / 10</span>
                </span>
              </div>
            </div>
          </div>

          {/* 3 Bold Win / Draw / Loss Counters */}
          <div className="grid grid-cols-3 divide-x divide-black/50 py-3 rounded-2xl bg-black/55">
            <div className="text-center px-2">
              <span className="block font-display text-2xl font-black text-[#F5DE9F] leading-none">
                {stats.wins}
              </span>
              <span className="block text-[9.5px] uppercase tracking-[0.16em] text-[#EAD5A8]/85 font-black mt-1.5">
                Wins
              </span>
            </div>
            <div className="text-center px-2">
              <span className="block font-display text-2xl font-black text-zinc-200 leading-none">
                {stats.draws}
              </span>
              <span className="block text-[9.5px] uppercase tracking-[0.16em] text-zinc-400 font-black mt-1.5">
                Draws
              </span>
            </div>
            <div className="text-center px-2">
              <span className="block font-display text-2xl font-black text-rose-400 leading-none">
                {stats.losses}
              </span>
              <span className="block text-[9.5px] uppercase tracking-[0.16em] text-rose-300/85 font-black mt-1.5">
                Losses
              </span>
            </div>
          </div>

          {/* Proportional Win / Draw / Loss Bar */}
          <div className="space-y-1.5">
            <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-black/75">
              {totalMatches > 0 ? (
                <>
                  <div
                    style={{ width: `${wPct}%` }}
                    className="h-full bg-gradient-to-r from-[#DFC083] to-[#F5DE9F] transition-[width] duration-300"
                  />
                  <div
                    style={{ width: `${dPct}%` }}
                    className="h-full bg-zinc-500 transition-[width] duration-300"
                  />
                  <div
                    style={{ width: `${lPct}%` }}
                    className="h-full bg-rose-500/90 transition-[width] duration-300"
                  />
                </>
              ) : (
                <div className="h-full w-full bg-zinc-800/70" />
              )}
            </div>
            <div className="flex items-center justify-between text-[10.5px] font-mono-tabular font-extrabold">
              <span className="text-[#F5DE9F]">WIN {winRate}%</span>
              <span className="text-zinc-400">DRAW {drawRate}%</span>
              <span className="text-rose-400">LOSE {lossRate}%</span>
            </div>
          </div>

          {/* Rating Trajectory + Accuracy / Peak */}
          <div className="pt-1">
            <div className="flex justify-between text-[10.5px] font-extrabold text-zinc-300 mb-1.5">
              <span>Rating Trajectory · Peak {stats.peakElo}</span>
              <span className="font-mono-tabular text-white">
                {totalMatches > 0 ? `${stats.averageAccuracy}% Avg Acc` : 'Ready'}
              </span>
            </div>
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="w-full h-14 bg-black/55 rounded-xl"
            >
              <line
                x1="0"
                y1="50"
                x2="100"
                y2="50"
                stroke="rgba(234,213,168,0.16)"
                strokeWidth="0.6"
              />
              <polyline
                fill="none"
                stroke="#EAD5A8"
                strokeWidth="2.4"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={eloGraph.polyline}
              />
            </svg>
          </div>
        </div>

        {/* 2. SAVED GAMES VAULT (Resume Anytime) */}
        {savedGames.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between px-0.5">
              <h3 className="text-xs font-black uppercase tracking-[0.14em] text-[#EAD5A8] flex items-center gap-1.5">
                <Bookmark className="w-3.5 h-3.5" />
                <span>Saved Games</span>
              </h3>
              <span className="text-[11px] font-mono-tabular font-extrabold text-zinc-300">
                {savedGames.length} {savedGames.length === 1 ? 'slot' : 'slots'}
              </span>
            </div>

            <div className="space-y-2.5">
              {savedGames.map((sg) => (
                <div
                  key={sg.id}
                  className="luxury-card rounded-2xl p-3 flex items-center gap-3"
                >
                  <div className="w-[74px] shrink-0 rounded-lg overflow-hidden shadow-md">
                    <Board2D
                      fen={sg.fen}
                      orientation={sg.playerColor}
                      pieceStyle={pieceStyle}
                      luxuryFinish={luxuryFinish}
                      showCoordinates={false}
                      interactive={false}
                      onMove={() => false}
                    />
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-xs font-black text-white truncate">{sg.title}</p>
                    <p className="text-[10.5px] font-extrabold text-zinc-300">
                      Move {Math.max(1, Math.ceil(sg.movesCount / 2))} ·{' '}
                      {sg.timeControl.label}
                      {sg.savedAtIso ? ` · ${formatShortTimestamp(sg.savedAtIso)}` : ''}
                    </p>
                    <p className="text-[10.5px] font-mono-tabular font-black">
                      <span className="text-[#F5DE9F]">Win {sg.winPct}%</span>
                      <span className="text-zinc-500"> · </span>
                      <span className="text-rose-400">Lose {sg.lossPct}%</span>
                    </p>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onResumeSavedGame(sg)}
                      className="px-3 py-1.5 rounded-xl bg-[#EAD5A8] text-[#09090B] text-[11px] font-black flex items-center gap-1 hover:brightness-95 active:scale-95 transition-transform duration-150"
                    >
                      <Play className="w-3 h-3 fill-current" />
                      <span>Resume</span>
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete saved game ${sg.title}`}
                      onClick={() => onDeleteSavedGame(sg.id)}
                      className="px-2 py-1 rounded-lg bg-black/55 text-zinc-400 hover:text-rose-400 text-[10px] font-bold flex items-center gap-1 active:scale-95 transition-colors duration-150"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 3. MATCH ARCHIVE — BIG BEAUTIFUL WIN / LOSE / DRAW CARDS */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="text-xs font-black uppercase tracking-[0.14em] text-white">
              Match Ledger · Every Win & Loss
            </h3>
            <span className="text-[11px] font-mono-tabular font-extrabold text-[#EAD5A8]">
              {winRate}% Win Rate
            </span>
          </div>

          {matches.length === 0 ? (
            <div className="luxury-card rounded-2xl p-6 text-center">
              <p className="text-xs font-extrabold text-zinc-300">
                No completed matches yet. Finish a match to see every WIN and LOSE showcased here with full lessons.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {matches.map((m) => {
                const analysis = m.analysis ?? [];
                const wrongMoves = analysis.filter(
                  (mv) =>
                    mv.color === m.playerColor &&
                    (mv.quality === 'Inaccuracy' ||
                      mv.quality === 'Mistake' ||
                      mv.quality === 'Blunder')
                );
                const isExpanded = expandedMatchId === m.id;
                const isWin = m.result === 'win';
                const isLoss = m.result === 'loss';

                const outcomeLabel = isWin ? 'WIN' : isLoss ? 'LOSE' : 'DRAW';
                const outcomeTextClass = isWin
                  ? 'text-[#F5DE9F] drop-shadow-[0_3px_14px_rgba(234,213,168,0.28)]'
                  : isLoss
                    ? 'text-rose-400 drop-shadow-[0_3px_14px_rgba(244,63,94,0.25)]'
                    : 'text-zinc-200';
                const cardWash = isWin
                  ? 'radial-gradient(circle at 8% 20%, rgba(234,213,168,0.16), transparent 62%)'
                  : isLoss
                    ? 'radial-gradient(circle at 8% 20%, rgba(244,63,94,0.15), transparent 62%)'
                    : 'radial-gradient(circle at 8% 20%, rgba(161,161,170,0.12), transparent 62%)';

                return (
                  <div
                    key={m.id}
                    className="luxury-card rounded-2xl overflow-hidden"
                    style={{ backgroundImage: cardWash }}
                  >
                    <div className="p-4 space-y-2.5">
                      {/* Top Row: Big Editorial WIN / LOSE / DRAW + Analyze */}
                      <div className="flex items-start justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => setExpandedMatchId(isExpanded ? null : m.id)}
                          className="flex-1 text-left min-w-0 group"
                        >
                          <div className="flex items-baseline gap-2.5">
                            <span
                              className={`font-display text-[34px] font-black tracking-[0.04em] leading-none ${outcomeTextClass}`}
                            >
                              {outcomeLabel}
                            </span>
                            {m.eloDelta !== 0 && (
                              <span
                                className={`text-xs font-mono-tabular font-black ${
                                  m.eloDelta > 0 ? 'text-[#EAD5A8]' : 'text-rose-400'
                                }`}
                              >
                                {m.eloDelta > 0 ? `+${m.eloDelta}` : m.eloDelta} ELO
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-black text-white truncate mt-1.5">
                            vs {m.opponentName}{' '}
                            <span className="font-mono-tabular font-extrabold text-zinc-400">
                              ({m.opponentElo})
                            </span>
                          </p>
                        </button>

                        <button
                          type="button"
                          onClick={() => onAnalyzeMatch(m)}
                          className="px-3.5 py-2 rounded-xl bg-[#EAD5A8] text-[#09090B] text-xs font-black shrink-0 hover:brightness-95 active:scale-95 transition-transform duration-150"
                        >
                          Analyze
                        </button>
                      </div>

                      {/* Bottom Row: Accuracy, Moves, Date & Expand Wrong Moves */}
                      <button
                        type="button"
                        onClick={() => setExpandedMatchId(isExpanded ? null : m.id)}
                        className="w-full flex items-center justify-between gap-2 pt-2 border-t border-black/45 text-[11px] font-extrabold text-zinc-300"
                      >
                        <span className="truncate">
                          <strong className="text-white font-mono-tabular">{m.accuracy}%</strong> Acc
                          {' · '}
                          {m.movesCount} mv
                          {analysis.length > 0 && (
                            <>
                              {' · '}
                              <strong className="text-white">
                                {wrongMoves.length} {wrongMoves.length === 1 ? 'slip' : 'slips'}
                              </strong>
                            </>
                          )}
                          {m.dateIso ? ` · ${formatShortTimestamp(m.dateIso)}` : ''}
                        </span>
                        <span className="flex items-center gap-1 text-[10.5px] font-black text-[#EAD5A8] shrink-0">
                          <span>{isExpanded ? 'Hide' : 'Lessons'}</span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </span>
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="bg-black/55 px-3.5 py-3 space-y-2 animate-smooth-enter">
                        {analysis.length === 0 ? (
                          <p className="text-xs font-extrabold text-zinc-300 py-1">
                            Tap Analyze above to inspect every move of this match.
                          </p>
                        ) : wrongMoves.length === 0 ? (
                          <p className="text-xs font-extrabold text-zinc-300 py-1">
                            Clean game — zero inaccuracies, mistakes, or blunders detected.
                          </p>
                        ) : (
                          wrongMoves.map((wm) => (
                            <div
                              key={wm.ply}
                              className="p-2.5 rounded-xl bg-black/65 space-y-1.5"
                            >
                              <button
                                type="button"
                                onClick={() => onAnalyzeMatch(m, wm.ply)}
                                className="w-full text-left space-y-1"
                              >
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-mono-tabular font-black text-white">
                                    {wm.moveNumber}
                                    {wm.color === 'w' ? '. ' : '... '}
                                    {wm.san}{' '}
                                    <span className="font-extrabold text-zinc-300">
                                      ({wm.quality})
                                    </span>
                                  </span>
                                  <span className="text-[11px] font-mono-tabular font-black text-[#EAD5A8]">
                                    Best: {wm.bestMoveSan}
                                  </span>
                                </div>
                                <p className="text-[11px] font-extrabold text-zinc-200 leading-relaxed">
                                  Lesson: {wm.comment}
                                </p>
                              </button>
                              <div className="flex items-center justify-end pt-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onRescueMistake({
                                      fen: wm.fenBefore,
                                      playerColor: m.playerColor,
                                      opponentName: m.opponentName,
                                      opponentElo: m.opponentElo,
                                      mistakeSan: wm.san,
                                      betterSan: wm.bestMoveSan,
                                    })
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-white/12 hover:bg-white hover:text-black text-[11px] font-black text-white flex items-center gap-1 active:scale-95 transition-transform transition-colors duration-150"
                                >
                                  <History className="w-3 h-3" />
                                  <span>Rescue in Time-Machine</span>
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 4. CHESS DNA & LEGEND TWIN + SHADOW CLONE DUEL */}
        {chessDNA && (
          <div className="luxury-card rounded-2xl p-4 space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10px] uppercase tracking-[0.16em] text-zinc-300 font-black block">
                  SixtyFour Chess DNA
                </span>
                <h3 className="font-display text-lg font-black text-white mt-0.5">
                  {chessDNA.archetype}
                </h3>
                <p className="text-xs font-extrabold text-zinc-300 mt-0.5 leading-snug">
                  {chessDNA.tagline}
                </p>
              </div>
              <div className="text-right shrink-0">
                <span className="text-[10px] uppercase tracking-[0.12em] text-zinc-300 font-black block">
                  Legend Match
                </span>
                <span className="text-lg font-mono-tabular font-black text-white">
                  {chessDNA.legendSimilarity}%
                </span>
                <span className="block text-[11px] font-black text-zinc-200">
                  {chessDNA.legendName}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              {[
                { label: 'Aggression & Initiative', value: chessDNA.aggression },
                { label: 'Tactical Sharpness', value: chessDNA.tacticalSharpness },
                { label: 'Endgame Conversion', value: chessDNA.endgameGrit },
              ].map((bar) => (
                <div key={bar.label} className="space-y-1">
                  <div className="flex justify-between text-[11px] font-black">
                    <span className="text-zinc-200">{bar.label}</span>
                    <span className="font-mono-tabular text-white">{bar.value}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-black/65 overflow-hidden">
                    <div
                      className="h-full bg-[#EAD5A8] transition-[width] duration-200 ease-out"
                      style={{ width: `${bar.value}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between text-[11px] font-extrabold text-zinc-300 pt-1.5">
              <span>
                Signature Piece:{' '}
                <strong className="text-white font-black">{chessDNA.favoritePieceLabel}</strong>
              </span>
              <span>{chessDNA.legendEra}</span>
            </div>

            {onDuelShadowClone && (
              <button
                type="button"
                onClick={onDuelShadowClone}
                className="w-full h-11 rounded-xl platinum-cta text-xs font-black tracking-wide flex items-center justify-center gap-2 hover:brightness-95 active:scale-[0.985] transition-transform transition-all duration-150"
              >
                <Swords className="w-4 h-4" />
                <span>Duel My Shadow Clone ({chessDNA.shadowBot.elo} ELO)</span>
              </button>
            )}
          </div>
        )}

        {/* 5. WEAKNESS DIAGNOSTICS & PIECE ACCURACY */}
        <div className="luxury-card rounded-2xl p-4 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[10px] uppercase tracking-[0.16em] text-zinc-300 font-black flex items-center gap-1">
                <Target className="w-3 h-3 text-white" />
                <span>Weakness & Piece Diagnostics</span>
              </span>
              <h3 className="text-base font-black text-white mt-0.5">
                {weaknessReport.topWeaknessTitle}
              </h3>
              <p className="text-xs font-extrabold text-zinc-300 mt-0.5">
                {weaknessReport.topWeaknessSubtitle}
              </p>
            </div>
            {weaknessReport.hasMatchData && (
              <div className="w-11 h-11 rounded-xl bg-[#EFEFF5] shadow-sm p-1.5 shrink-0">
                <ChessPiece2D
                  type={weaknessReport.weakestPiece.piece}
                  color="b"
                  styleId={pieceStyle}
                  luxuryFinish={luxuryFinish}
                />
              </div>
            )}
          </div>

          <p className="text-xs font-extrabold text-zinc-200 leading-relaxed bg-black/55 rounded-xl p-3">
            {weaknessReport.coachingAdvice}
          </p>

          {/* 6-Piece Accuracy Breakdown */}
          <div>
            <div className="flex items-center justify-between text-[11px] font-black text-zinc-300 mb-2">
              <span>Piece-by-Piece Precision</span>
              <span>Moves · Errors · Acc</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {weaknessReport.pieceStats.map((ps) => {
                const isWeakest =
                  weaknessReport.hasMatchData &&
                  weaknessReport.weakestPiece.piece === ps.piece &&
                  ps.errorCount > 0;
                return (
                  <div
                    key={ps.piece}
                    className={`rounded-xl p-2.5 transition-colors duration-150 ${
                      isWeakest
                        ? 'bg-[#EAD5A8] text-[#09090B] shadow-lg'
                        : 'bg-black/55 text-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="w-6 h-6 rounded-md bg-[#EFEFF5] p-0.5 shrink-0">
                        <ChessPiece2D
                          type={ps.piece}
                          color="b"
                          styleId={pieceStyle}
                          luxuryFinish={luxuryFinish}
                        />
                      </div>
                      <span className="text-xs font-mono-tabular font-bold">
                        {ps.moves > 0 ? `${ps.accuracy}%` : '—'}
                      </span>
                    </div>
                    <p className="text-[11px] font-bold mt-1.5">{ps.label}</p>
                    <p
                      className={`text-[10px] font-mono-tabular font-medium ${
                        isWeakest ? 'text-zinc-800' : 'text-zinc-300'
                      }`}
                    >
                      {ps.moves} mv · {ps.errorCount} err
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Phase Breakdown (Opening / Middlegame / Endgame) */}
          <div className="grid grid-cols-3 gap-2">
            {weaknessReport.phaseStats.map((ph) => {
              const isWeakPhase =
                weaknessReport.hasMatchData &&
                weaknessReport.weakestPhase.phase === ph.phase &&
                ph.errorCount > 0;
              return (
                <div
                  key={ph.phase}
                  className={`rounded-xl p-2.5 text-center ${
                    isWeakPhase
                      ? 'bg-[#EAD5A8] text-[#09090B] shadow-md'
                      : 'bg-black/55 text-white'
                  }`}
                >
                  <span
                    className={`block text-[10px] uppercase tracking-wider font-black ${
                      isWeakPhase ? 'text-zinc-700' : 'text-zinc-300'
                    }`}
                  >
                    {ph.label}
                  </span>
                  <span className="block text-sm font-mono-tabular font-black mt-0.5">
                    {ph.moves > 0 ? `${ph.accuracy}%` : '—'}
                  </span>
                  <span
                    className={`block text-[10px] font-extrabold ${
                      isWeakPhase ? 'text-zinc-700' : 'text-zinc-300'
                    }`}
                  >
                    {ph.errorCount} {ph.errorCount === 1 ? 'slip' : 'slips'}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Weak Move Pattern Summary */}
          {weaknessReport.hasMatchData && weaknessReport.totalErrors > 0 && (
            <div className="space-y-1.5 pt-2">
              <span className="text-[11px] font-black uppercase tracking-[0.12em] text-white block">
                Where Points Are Lost
              </span>
              {weaknessReport.categoryStats
                .filter((c) => c.count > 0)
                .map((cat) => (
                  <div key={cat.key} className="flex items-center justify-between text-xs py-1">
                    <div className="min-w-0 pr-2">
                      <span className="font-black text-white block">{cat.label}</span>
                      <span className="text-[11px] font-extrabold text-zinc-300">
                        {cat.description}
                      </span>
                    </div>
                    <span className="font-mono-tabular font-black text-white shrink-0">
                      {cat.count}
                    </span>
                  </div>
                ))}
            </div>
          )}

          {/* Direct CTA to Special Teaching Studio */}
          <button
            type="button"
            onClick={() => onStartSpecialTeaching()}
            className="w-full h-11 rounded-xl platinum-cta text-xs font-black tracking-wide flex items-center justify-center gap-2 hover:brightness-95 active:scale-[0.985] transition-transform transition-all duration-150"
          >
            <BookOpen className="w-4 h-4" />
            <span>
              {weaknessReport.hasMatchData
                ? `Open Special Teaching · Fix ${weaknessReport.weakestPiece.label} & ${weaknessReport.weakestPhase.label}`
                : 'Open Personal Weakness Coach'}
            </span>
          </button>
        </div>

        {/* 6. SECONDARY CAREER METRICS */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="luxury-card rounded-2xl p-3.5">
            <p className="text-xs font-extrabold text-zinc-300">Cup & Bullet Ladder</p>
            <p className="text-xl font-mono-tabular font-black text-[#F5DE9F] mt-1">
              {stats.cupWins ?? 0}{' '}
              <span className="text-xs font-extrabold text-zinc-300">
                {(stats.cupWins ?? 0) === 1 ? 'Cup' : 'Cups'}
              </span>
            </p>
            <p className="text-[11px] text-zinc-300 mt-0.5 font-mono-tabular font-extrabold">
              Ladder Best: {stats.bulletLadderBest ?? 0} wins
            </p>
          </div>
          <div className="luxury-card rounded-2xl p-3.5">
            <p className="text-xs font-extrabold text-zinc-300">Rush & Gauntlet</p>
            <p className="text-xl font-mono-tabular font-black text-white mt-1">
              {stats.rushBestScore ?? 0}{' '}
              <span className="text-xs font-extrabold text-zinc-300">
                · Stg {stats.gauntletBestStage ?? 0}/5
              </span>
            </p>
            <p className="text-[11px] text-zinc-300 mt-0.5 font-mono-tabular font-extrabold">
              {stats.gauntletWins ?? 0} Gauntlet Cleared
            </p>
          </div>
          <div className="luxury-card rounded-2xl p-3.5 col-span-2">
            <p className="text-xs font-extrabold text-zinc-300">Academy & Puzzles</p>
            <p className="text-xl font-mono-tabular font-black text-white mt-1">
              {stats.completedLessons.length + masterclassesDone}
              <span className="text-xs font-extrabold text-zinc-300">
                /{totalDrills + GRANDMASTER_STUDIES.length}
              </span>
              <span className="text-xs font-extrabold text-[#EAD5A8] ml-2">
                {stats.puzzlesSolved} Puzzles · {(stats.clearedBlunderKeys ?? []).length} Blunders Cleared
              </span>
            </p>
          </div>
        </div>

        {/* 6B. PRESTIGE MEDALS CABINET */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="text-xs font-black uppercase tracking-[0.12em] text-white flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-[#EAD5A8]" />
              <span>Prestige Medals</span>
            </h3>
            <span className="text-[11px] font-mono-tabular font-extrabold text-zinc-300">
              {(stats.medals ?? []).length}/{PRESTIGE_MEDALS.length} unlocked
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {PRESTIGE_MEDALS.map((medal) => {
              const earned = (stats.medals ?? []).includes(medal.id);
              return (
                <div
                  key={medal.id}
                  className={`luxury-card rounded-2xl p-3 space-y-1 ${earned ? '' : 'opacity-60'}`}
                >
                  <div className="flex items-center gap-1.5">
                    <Trophy
                      className={`w-3.5 h-3.5 shrink-0 ${earned ? 'text-[#F5DE9F]' : 'text-zinc-500'}`}
                    />
                    <span className="text-xs font-black text-white truncate">{medal.title}</span>
                  </div>
                  <p className="text-[10.5px] font-medium text-zinc-300 leading-snug">
                    {earned ? medal.subtitle : medal.howToEarn}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* 6C. OPENING REPERTOIRE MASTERY STARS */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="text-xs font-black uppercase tracking-[0.12em] text-white flex items-center gap-1.5">
              <Star className="w-3.5 h-3.5 text-[#F5DE9F] fill-[#F5DE9F]" />
              <span>Opening Repertoire Stars</span>
            </h3>
            <span className="text-[11px] font-mono-tabular font-extrabold text-zinc-300">
              {OPENING_GUIDE_LINES.reduce((s, o) => s + (stats.openingMastery?.[o.id]?.stars ?? 0), 0)}/
              {OPENING_GUIDE_LINES.length * 3}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {OPENING_GUIDE_LINES.map((op) => {
              const entry = stats.openingMastery?.[op.id];
              const stars = entry?.stars ?? 0;
              return (
                <div key={op.id} className="luxury-card rounded-2xl p-3 space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-black text-white truncate">{op.shortName}</span>
                    <span className="flex items-center gap-0.5 shrink-0">
                      {[1, 2, 3].map((n) => (
                        <Star
                          key={n}
                          className={`w-2.5 h-2.5 ${
                            n <= stars ? 'fill-[#F5DE9F] text-[#F5DE9F]' : 'text-zinc-600'
                          }`}
                        />
                      ))}
                    </span>
                  </div>
                  <p className="text-[10px] font-bold text-zinc-300">
                    {op.playerColor === 'w' ? 'White' : 'Black'}
                    {entry?.wins ? ` · ${entry.wins}W` : ''}
                    {entry?.bestAccuracy ? ` · ${entry.bestAccuracy}%` : ''}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* 7. MUSEUM OF BRILLIANCIES (!!) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="text-xs font-black uppercase tracking-[0.12em] text-white flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Museum of Brilliancies (!!)</span>
            </h3>
            <span className="text-[11px] font-mono-tabular font-extrabold text-zinc-300">
              {brilliancies.length} saved
            </span>
          </div>

          {brilliancies.length === 0 ? (
            <div className="luxury-card rounded-2xl p-4">
              <p className="text-xs font-extrabold text-zinc-300">
                Play a sound tactical sacrifice during any match to automatically enshrine it as a Brilliancy (!!) here.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {brilliancies.map((b) => (
                <div key={b.id} className="luxury-card rounded-2xl p-3 flex items-center gap-3">
                  <div className="w-24 shrink-0">
                    <Board2D
                      fen={b.fenAfter}
                      orientation={b.playerColor}
                      pieceStyle={pieceStyle}
                      luxuryFinish={luxuryFinish}
                      showCoordinates={false}
                      interactive={false}
                      lastMove={{ from: b.from, to: b.to }}
                      onMove={() => false}
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-black text-white truncate">
                        {b.san}!! · {b.title}
                      </span>
                    </div>
                    <p className="text-[11px] font-extrabold text-zinc-300">vs {b.opponentName}</p>
                    <p className="text-[11px] font-extrabold text-zinc-200 leading-relaxed line-clamp-3">
                      {b.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 8. BOT RIVALRY LEDGER */}
        {botRivalryEntries.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-0.5">
              <h3 className="text-xs font-black uppercase tracking-[0.12em] text-white flex items-center gap-1.5">
                <Swords className="w-3.5 h-3.5" />
                <span>Bot Rivalry Ledger</span>
              </h3>
              <span className="text-[11px] font-extrabold text-zinc-300">Head-to-Head</span>
            </div>
            <div className="luxury-card rounded-2xl divide-y divide-black/45 overflow-hidden">
              {botRivalryEntries.map(({ bot, record }) => {
                const isNemesis = record.consecutiveLosses >= 2;
                return (
                  <div
                    key={bot.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-black text-white truncate">
                          {bot.name}
                        </span>
                        <span className="text-[11px] font-mono-tabular font-extrabold text-zinc-300">
                          ({bot.elo})
                        </span>
                      </div>
                      <span className="text-[10.5px] font-extrabold text-zinc-300">
                        {bot.title}
                      </span>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="block text-xs font-mono-tabular font-black text-white">
                        {record.wins}W · {record.draws}D · {record.losses}L
                      </span>
                      {isNemesis && (
                        <span className="text-[10px] font-black uppercase tracking-wider text-zinc-200">
                          Active Nemesis
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
