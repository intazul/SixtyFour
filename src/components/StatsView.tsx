import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ChevronUp,
  History,
  Sparkles,
  Swords,
  Target,
} from 'lucide-react';
import {
  BrainProfile,
  ChessDNAProfile,
  LuxuryFinishId,
  MatchRecord,
  PieceColor,
  PieceStyleId,
  PlayerStats,
} from '../types/chess';
import { analyzeFullGame } from '../engine/chessAI';
import { TRAINING_MODULES } from '../data/training';
import { GRANDMASTER_STUDIES } from '../data/grandmasters';
import { BOT_OPPONENTS } from '../data/opponents';
import { WeaknessReport } from '../utils/weaknessAnalysis';
import { Board2D } from './Board2D';
import { ChessPiece2D } from './ChessPieces2D';

interface StatsViewProps {
  stats: PlayerStats;
  brainProfile: BrainProfile;
  weaknessReport: WeaknessReport;
  chessDNA?: ChessDNAProfile;
  matches: MatchRecord[];
  pieceStyle?: PieceStyleId;
  luxuryFinish?: LuxuryFinishId;
  onAnalyzeMatch: (match: MatchRecord, initialPly?: number) => void;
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

export const StatsView: React.FC<StatsViewProps> = ({
  stats,
  brainProfile,
  weaknessReport,
  chessDNA,
  matches,
  pieceStyle = 'staunton',
  luxuryFinish = 'obsidian',
  onAnalyzeMatch,
  onStartSpecialTeaching,
  onDuelShadowClone,
  onRescueMistake,
  onBack,
}) => {
  const [expandedMatchId, setExpandedMatchId] = useState<string | null>(matches[0]?.id ?? null);

  const winRate = stats.gamesPlayed > 0 ? Math.round((stats.wins / stats.gamesPlayed) * 100) : 0;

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
    <div className="flex flex-col h-full overflow-hidden bg-white/70">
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
        <h2 className="font-display text-base font-extrabold text-black">Analytics & Score</h2>
        <div className="w-16" />
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar px-4 py-4 space-y-4">
        {/* 1. CHESS SCORE PRIORITY HERO CARD */}
        <div className="rounded-3xl bg-black text-white p-5 space-y-4 shadow-[0_18px_40px_-10px_rgba(0,0,0,0.55)] border border-white/15">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[10px] uppercase tracking-[0.2em] text-zinc-400 font-bold block">
                SixtyFour Chess Score
              </span>
              <div className="flex items-baseline gap-2.5 mt-1">
                <span className="text-5xl font-mono-tabular font-extrabold tracking-tight text-white leading-none">
                  {brainProfile.overallScore.toFixed(2)}
                </span>
                <span className="text-sm font-mono-tabular font-bold text-zinc-400">/ 10.00</span>
              </div>
              <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-zinc-200 mt-2">
                {brainProfile.rankTitle}
              </p>
            </div>

            <div className="text-right space-y-2 shrink-0">
              <div>
                <span className="text-[10px] uppercase tracking-[0.14em] text-zinc-400 font-bold block">
                  Rating ELO
                </span>
                <span className="text-2xl font-mono-tabular font-extrabold text-white">
                  {stats.elo}
                </span>
              </div>
              <div>
                <span className="text-[10px] uppercase tracking-[0.14em] text-zinc-400 font-bold block">
                  Peak ELO
                </span>
                <span className="text-sm font-mono-tabular font-bold text-zinc-200">
                  {stats.peakElo}
                </span>
              </div>
            </div>
          </div>

          {/* 3 Bold Hero Sub-metrics */}
          <div className="grid grid-cols-3 divide-x divide-white/15 py-2.5 rounded-2xl bg-white/[0.06] border border-white/12">
            <div className="text-center px-2">
              <span className="block text-[9.5px] uppercase tracking-[0.14em] text-zinc-400 font-bold">
                Win Rate
              </span>
              <span className="block text-base font-mono-tabular font-extrabold text-white mt-0.5">
                {winRate}%
              </span>
            </div>
            <div className="text-center px-2">
              <span className="block text-[9.5px] uppercase tracking-[0.14em] text-zinc-400 font-bold">
                Accuracy
              </span>
              <span className="block text-base font-mono-tabular font-extrabold text-white mt-0.5">
                {stats.gamesPlayed > 0 ? `${stats.averageAccuracy}%` : '—'}
              </span>
            </div>
            <div className="text-center px-2">
              <span className="block text-[9.5px] uppercase tracking-[0.14em] text-zinc-400 font-bold">
                Matches
              </span>
              <span className="block text-base font-mono-tabular font-extrabold text-white mt-0.5">
                {stats.gamesPlayed}
              </span>
            </div>
          </div>

          {/* Rating Trajectory */}
          <div>
            <div className="flex justify-between text-[11px] font-bold text-zinc-400 mb-1.5">
              <span>Rating Trajectory</span>
              <span className="font-mono-tabular text-zinc-200">
                {stats.wins}W · {stats.draws}D · {stats.losses}L
              </span>
            </div>
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="w-full h-16 bg-white/[0.05] rounded-xl border border-white/12"
            >
              <line x1="0" y1="50" x2="100" y2="50" stroke="rgba(255,255,255,0.12)" strokeWidth="0.6" />
              <polyline
                fill="none"
                stroke="#FFFFFF"
                strokeWidth="2.4"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={eloGraph.polyline}
              />
            </svg>
          </div>
        </div>

        {/* 1B. CHESS DNA & LEGEND TWIN + SHADOW CLONE DUEL */}
        {chessDNA && (
          <div className="luxury-card rounded-2xl p-4 space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10px] uppercase tracking-[0.16em] text-zinc-500 font-bold block">
                  SixtyFour Chess DNA
                </span>
                <h3 className="font-display text-lg font-extrabold text-black mt-0.5">
                  {chessDNA.archetype}
                </h3>
                <p className="text-xs font-medium text-zinc-600 mt-0.5 leading-snug">
                  {chessDNA.tagline}
                </p>
              </div>
              <div className="text-right shrink-0">
                <span className="text-[10px] uppercase tracking-[0.12em] text-zinc-500 font-bold block">
                  Legend Match
                </span>
                <span className="text-lg font-mono-tabular font-extrabold text-black">
                  {chessDNA.legendSimilarity}%
                </span>
                <span className="block text-[11px] font-bold text-black">{chessDNA.legendName}</span>
              </div>
            </div>

            <div className="space-y-2">
              {[
                { label: 'Aggression & Initiative', value: chessDNA.aggression },
                { label: 'Tactical Sharpness', value: chessDNA.tacticalSharpness },
                { label: 'Endgame Conversion', value: chessDNA.endgameGrit },
              ].map((bar) => (
                <div key={bar.label} className="space-y-1">
                  <div className="flex justify-between text-[11px] font-bold">
                    <span className="text-zinc-700">{bar.label}</span>
                    <span className="font-mono-tabular text-black">{bar.value}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-zinc-200 overflow-hidden">
                    <div
                      className="h-full bg-black transition-all duration-300"
                      style={{ width: `${bar.value}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-600 pt-1 border-t border-black/10">
              <span>Signature Piece: <strong className="text-black">{chessDNA.favoritePieceLabel}</strong></span>
              <span>{chessDNA.legendEra}</span>
            </div>

            {onDuelShadowClone && (
              <button
                type="button"
                onClick={onDuelShadowClone}
                className="w-full h-11 rounded-xl obsidian-cta text-white text-xs font-extrabold tracking-wide flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
              >
                <Swords className="w-4 h-4" />
                <span>Duel My Shadow Clone ({chessDNA.shadowBot.elo} ELO)</span>
              </button>
            )}
          </div>
        )}

        {/* 2. WEAKNESS DIAGNOSTICS & PIECE ACCURACY */}
        <div className="luxury-card rounded-2xl p-4 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[10px] uppercase tracking-[0.16em] text-zinc-500 font-bold flex items-center gap-1">
                <Target className="w-3 h-3 text-black" />
                <span>Weakness & Piece Diagnostics</span>
              </span>
              <h3 className="text-base font-extrabold text-black mt-0.5">
                {weaknessReport.topWeaknessTitle}
              </h3>
              <p className="text-xs font-semibold text-zinc-600 mt-0.5">
                {weaknessReport.topWeaknessSubtitle}
              </p>
            </div>
            {weaknessReport.hasMatchData && (
              <div className="w-11 h-11 rounded-xl bg-[#F4F4F7] border border-black/15 p-1.5 shrink-0">
                <ChessPiece2D
                  type={weaknessReport.weakestPiece.piece}
                  color="b"
                  styleId={pieceStyle}
                  luxuryFinish={luxuryFinish}
                />
              </div>
            )}
          </div>

          <p className="text-xs font-medium text-zinc-700 leading-relaxed bg-[#F6F6F8] border border-black/10 rounded-xl p-3">
            {weaknessReport.coachingAdvice}
          </p>

          {/* 6-Piece Accuracy Breakdown */}
          <div>
            <div className="flex items-center justify-between text-[11px] font-bold text-zinc-500 mb-2">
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
                    className={`rounded-xl p-2.5 border transition-colors ${
                      isWeakest
                        ? 'bg-black text-white border-black shadow-sm'
                        : 'bg-[#F6F6F8] text-black border-black/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="w-6 h-6 rounded-md bg-white border border-black/15 p-0.5 shrink-0">
                        <ChessPiece2D
                          type={ps.piece}
                          color="b"
                          styleId={pieceStyle}
                          luxuryFinish={luxuryFinish}
                        />
                      </div>
                      <span className="text-xs font-mono-tabular font-extrabold">
                        {ps.moves > 0 ? `${ps.accuracy}%` : '—'}
                      </span>
                    </div>
                    <p className="text-[11px] font-extrabold mt-1.5">{ps.label}</p>
                    <p
                      className={`text-[10px] font-mono-tabular font-semibold ${
                        isWeakest ? 'text-zinc-300' : 'text-zinc-500'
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
                  className={`rounded-xl p-2.5 border text-center ${
                    isWeakPhase ? 'bg-white border-black ring-1 ring-black' : 'bg-white border-black/12'
                  }`}
                >
                  <span className="block text-[10px] uppercase tracking-wider font-bold text-zinc-500">
                    {ph.label}
                  </span>
                  <span className="block text-sm font-mono-tabular font-extrabold text-black mt-0.5">
                    {ph.moves > 0 ? `${ph.accuracy}%` : '—'}
                  </span>
                  <span className="block text-[10px] font-semibold text-zinc-500">
                    {ph.errorCount} {ph.errorCount === 1 ? 'slip' : 'slips'}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Weak Move Pattern Summary */}
          {weaknessReport.hasMatchData && weaknessReport.totalErrors > 0 && (
            <div className="space-y-1.5 pt-1 border-t border-black/10">
              <span className="text-[11px] font-extrabold text-black block">
                Where Points Are Lost
              </span>
              {weaknessReport.categoryStats
                .filter((c) => c.count > 0)
                .map((cat) => (
                  <div key={cat.key} className="flex items-center justify-between text-xs py-1">
                    <div className="min-w-0 pr-2">
                      <span className="font-bold text-black block">{cat.label}</span>
                      <span className="text-[11px] font-medium text-zinc-600">{cat.description}</span>
                    </div>
                    <span className="font-mono-tabular font-extrabold text-black shrink-0">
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
            className="w-full h-11 rounded-xl obsidian-cta text-white text-xs font-extrabold tracking-wide flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
          >
            <BookOpen className="w-4 h-4" />
            <span>
              {weaknessReport.hasMatchData
                ? `Open Special Teaching · Fix ${weaknessReport.weakestPiece.label} & ${weaknessReport.weakestPhase.label}`
                : 'Open Personal Weakness Coach'}
            </span>
          </button>
        </div>

        {/* Secondary Career Metrics */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="luxury-card rounded-2xl p-3.5">
            <p className="text-xs font-bold text-zinc-500">Rush & Gauntlet</p>
            <p className="text-xl font-mono-tabular font-extrabold text-black mt-1">
              {stats.rushBestScore ?? 0}{' '}
              <span className="text-xs font-bold text-zinc-500">
                · Stg {stats.gauntletBestStage ?? 0}/5
              </span>
            </p>
            <p className="text-[11px] text-zinc-600 mt-0.5 font-mono-tabular font-semibold">
              {stats.gauntletWins ?? 0} Gauntlet Cleared
            </p>
          </div>
          <div className="luxury-card rounded-2xl p-3.5">
            <p className="text-xs font-bold text-zinc-500">Academy & Puzzles</p>
            <p className="text-xl font-mono-tabular font-extrabold text-black mt-1">
              {stats.completedLessons.length + masterclassesDone}
              <span className="text-xs font-bold text-zinc-500">
                /{totalDrills + GRANDMASTER_STUDIES.length}
              </span>
            </p>
            <p className="text-[11px] text-zinc-600 mt-0.5 font-mono-tabular font-semibold">
              {stats.puzzlesSolved} Solved · {(stats.completedEndgameBosses ?? []).length} Bosses · {(stats.completedTraps ?? []).length} Traps
            </p>
          </div>
        </div>

        {/* Outcome Distribution Bar */}
        {stats.gamesPlayed > 0 && (
          <div className="luxury-card rounded-2xl p-3.5 space-y-2">
            <div className="flex justify-between text-xs font-bold text-zinc-600">
              <span>Outcome Distribution</span>
              <span className="font-mono-tabular text-black">
                {stats.wins} / {stats.draws} / {stats.losses}
              </span>
            </div>
            <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-zinc-200 border border-black/15">
              <div style={{ width: `${wPct}%` }} className="bg-black h-full" />
              <div style={{ width: `${dPct}%` }} className="bg-zinc-400 h-full" />
              <div style={{ width: `${lPct}%` }} className="bg-white h-full" />
            </div>
          </div>
        )}

        {/* Museum of Brilliancies (!!) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="text-xs font-extrabold text-black flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Museum of Brilliancies (!!)</span>
            </h3>
            <span className="text-[11px] font-mono-tabular font-bold text-zinc-600">
              {brilliancies.length} saved
            </span>
          </div>

          {brilliancies.length === 0 ? (
            <div className="luxury-card rounded-2xl p-4">
              <p className="text-xs font-medium text-zinc-600">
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
                      <span className="text-xs font-extrabold text-black truncate">
                        {b.san}!! · {b.title}
                      </span>
                    </div>
                    <p className="text-[11px] font-bold text-zinc-500">vs {b.opponentName}</p>
                    <p className="text-[11px] font-medium text-zinc-700 leading-relaxed line-clamp-3">
                      {b.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Bot Rivalry Ledger */}
        {botRivalryEntries.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between px-0.5">
              <h3 className="text-xs font-extrabold text-black flex items-center gap-1.5">
                <Swords className="w-3.5 h-3.5" />
                <span>Bot Rivalry Ledger</span>
              </h3>
              <span className="text-[11px] font-bold text-zinc-500">Head-to-Head</span>
            </div>
            <div className="luxury-card rounded-2xl divide-y divide-black/10 overflow-hidden">
              {botRivalryEntries.map(({ bot, record }) => {
                const isNemesis = record.consecutiveLosses >= 2;
                return (
                  <div
                    key={bot.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-extrabold text-black truncate">
                          {bot.name}
                        </span>
                        <span className="text-[11px] font-mono-tabular font-bold text-zinc-500">
                          ({bot.elo})
                        </span>
                      </div>
                      <span className="text-[10.5px] font-semibold text-zinc-500">{bot.title}</span>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="block text-xs font-mono-tabular font-extrabold text-black">
                        {record.wins}W · {record.draws}D · {record.losses}L
                      </span>
                      {isNemesis && (
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-black">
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

        {/* Every Game's Wrong Moves & Lessons */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between px-0.5">
            <h3 className="text-xs font-extrabold text-black">
              Match Archive · Wrong Moves & Lessons
            </h3>
            <span className="text-[11px] font-bold text-zinc-500">Inspect or Rescue</span>
          </div>

          {matches.length === 0 ? (
            <div className="luxury-card rounded-2xl p-6 text-center">
              <p className="text-xs font-semibold text-zinc-600">
                No completed matches yet. Play a match to inspect every inaccuracy, mistake, and tactical lesson here.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {matches.map((m) => {
                const analysis =
                  m.analysis && m.analysis.length > 0
                    ? m.analysis
                    : analyzeFullGame(m.pgn, m.playerColor).moves;
                const wrongMoves = analysis.filter(
                  (mv) =>
                    mv.color === m.playerColor &&
                    (mv.quality === 'Inaccuracy' ||
                      mv.quality === 'Mistake' ||
                      mv.quality === 'Blunder')
                );
                const isExpanded = expandedMatchId === m.id;

                return (
                  <div key={m.id} className="luxury-card rounded-2xl overflow-hidden">
                    <div className="p-3.5 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setExpandedMatchId(isExpanded ? null : m.id)}
                        className="flex-1 text-left min-w-0 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs">
                            <span className="font-extrabold text-black truncate">
                              {m.result === 'win'
                                ? 'Victory'
                                : m.result === 'loss'
                                  ? 'Defeat'
                                  : 'Draw'}{' '}
                              vs {m.opponentName}
                            </span>
                            <span className="font-mono-tabular font-bold text-zinc-500">
                              ({m.opponentElo})
                            </span>
                          </div>
                          <p className="text-[11px] font-semibold text-zinc-600 mt-0.5">
                            {m.accuracy}% Accuracy ·{' '}
                            <strong className="text-black font-extrabold">
                              {wrongMoves.length} wrong {wrongMoves.length === 1 ? 'move' : 'moves'}
                            </strong>
                            {m.eloDelta !== 0 && (
                              <span className="font-mono-tabular font-bold">
                                {' '}
                                · {m.eloDelta >= 0 ? `+${m.eloDelta}` : m.eloDelta} ELO
                              </span>
                            )}
                          </p>
                        </div>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-zinc-600 shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-zinc-600 shrink-0" />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onAnalyzeMatch(m)}
                        className="px-3.5 py-1.5 rounded-xl bg-black text-white text-xs font-bold shrink-0 hover:bg-zinc-800 transition-colors"
                      >
                        Analyze
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-black/10 bg-[#FAFAFC] px-3.5 py-2.5 space-y-2">
                        {wrongMoves.length === 0 ? (
                          <p className="text-xs font-semibold text-zinc-600 py-1">
                            Clean game — zero inaccuracies, mistakes, or blunders detected.
                          </p>
                        ) : (
                          wrongMoves.map((wm) => (
                            <div
                              key={wm.ply}
                              className="p-2.5 rounded-xl bg-white border border-black/10 space-y-1.5"
                            >
                              <button
                                type="button"
                                onClick={() => onAnalyzeMatch(m, wm.ply)}
                                className="w-full text-left space-y-1"
                              >
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-mono-tabular font-extrabold text-black">
                                    {wm.moveNumber}
                                    {wm.color === 'w' ? '. ' : '... '}
                                    {wm.san}{' '}
                                    <span className="font-semibold text-zinc-500">
                                      ({wm.quality})
                                    </span>
                                  </span>
                                  <span className="text-[11px] font-mono-tabular font-extrabold text-black">
                                    Best: {wm.bestMoveSan}
                                  </span>
                                </div>
                                <p className="text-[11px] font-medium text-zinc-700 leading-relaxed">
                                  Lesson: {wm.comment}
                                </p>
                              </button>
                              <div className="flex items-center justify-end pt-1 border-t border-black/8">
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
                                  className="px-2.5 py-1 rounded-lg bg-[#F3F3F6] border border-black/12 hover:bg-black hover:text-white text-[11px] font-bold text-black flex items-center gap-1 transition-colors"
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
      </div>
    </div>
  );
};
