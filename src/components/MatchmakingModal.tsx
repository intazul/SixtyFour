import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  X,
  Brain,
  Cpu,
  GraduationCap,
  Users,
  ShieldAlert,
  EyeOff,
  Crosshair,
  History,
  Flame,
  Crown,
  Zap,
  Swords,
  Copy,
} from 'lucide-react';
import { BOT_OPPONENTS, TIME_CONTROLS, matchOpponentByElo } from '../data/opponents';
import { TIME_MACHINE_SCENARIOS } from '../data/puzzles';
import { ASYMMETRIC_PRESETS } from '../data/variants';
import { findPlayerRescuePosition } from '../engine/chessAI';
import {
  BotOpponent,
  BotRivalry,
  ChessDNAProfile,
  GameMode,
  MatchRecord,
  PieceColor,
  TimeControl,
} from '../types/chess';

interface MatchmakingModalProps {
  isOpen: boolean;
  playerElo: number;
  brainScore: number;
  currentTimeControl: TimeControl;
  matches: MatchRecord[];
  botRivalries?: Record<string, BotRivalry>;
  chessDNA?: ChessDNAProfile;
  onClose: () => void;
  onStartMatch: (config: {
    mode: GameMode;
    opponent: BotOpponent;
    timeControl: TimeControl;
    playerColor: PieceColor;
    initialFen?: string;
    briefing?: string;
  }) => void;
}

export const MatchmakingModal: React.FC<MatchmakingModalProps> = ({
  isOpen,
  playerElo,
  brainScore,
  currentTimeControl,
  matches,
  botRivalries = {},
  chessDNA,
  onClose,
  onStartMatch,
}) => {
  const [mode, setMode] = useState<GameMode>('ranked');
  const [selectedBotId, setSelectedBotId] = useState<string>(matchOpponentByElo(playerElo).id);
  const [selectedAsymId, setSelectedAsymId] = useState<string>(ASYMMETRIC_PRESETS[0].id);
  const [selectedTimeId, setSelectedTimeId] = useState<string>(currentTimeControl.id);
  const [useCustomTime, setUseCustomTime] = useState(false);
  const [customMinutes, setCustomMinutes] = useState(10);
  const [customIncrement, setCustomIncrement] = useState(5);
  const [colorPref, setColorPref] = useState<'w' | 'b' | 'random'>('w');
  const [searching, setSearching] = useState(false);
  const [matchedBot, setMatchedBot] = useState<BotOpponent | null>(null);

  const activeTimeControl: TimeControl = useCustomTime
    ? {
        id: `custom-${customMinutes}-${customIncrement}`,
        label: `${customMinutes} + ${customIncrement}`,
        category: customMinutes <= 2 ? 'Bullet' : customMinutes <= 5 ? 'Blitz' : 'Rapid',
        minutes: customMinutes,
        increment: customIncrement,
      }
    : TIME_CONTROLS.find((t) => t.id === selectedTimeId) ?? TIME_CONTROLS[4];

  const playerRescue = findPlayerRescuePosition(matches);

  const handleLaunch = () => {
    const resolvedColor: PieceColor =
      colorPref === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorPref;

    if (mode === 'ranked') {
      setSearching(true);
      const paired = matchOpponentByElo(playerElo);
      setMatchedBot(paired);
      window.setTimeout(() => {
        setSearching(false);
        setMatchedBot(null);
        onStartMatch({
          mode: 'ranked',
          opponent: paired,
          timeControl: activeTimeControl,
          playerColor: resolvedColor,
        });
      }, 220);
      return;
    }

    if (mode === 'gauntlet') {
      const startBot =
        BOT_OPPONENTS.find((b) => b.elo >= Math.max(620, playerElo - 220)) ?? BOT_OPPONENTS[1];
      onStartMatch({
        mode: 'gauntlet',
        opponent: startBot,
        timeControl: activeTimeControl.minutes === 0 ? TIME_CONTROLS[4] : activeTimeControl,
        playerColor: resolvedColor,
        briefing: 'Stage 1 of 5 · Defeat each challenger to draft a roguelite perk.',
      });
      return;
    }

    if (mode === 'timemachine') {
      if (playerRescue) {
        const rescueBot =
          BOT_OPPONENTS.find((b) => b.name === playerRescue.opponentName) ??
          matchOpponentByElo(playerRescue.opponentElo);
        onStartMatch({
          mode: 'timemachine',
          opponent: rescueBot,
          timeControl: activeTimeControl,
          playerColor: playerRescue.playerColor,
          initialFen: playerRescue.fen,
          briefing: `Rescue your blunder (${playerRescue.mistakeSan}). Hint idea: ${playerRescue.betterSan}.`,
        });
        return;
      }
      const scenario = TIME_MACHINE_SCENARIOS[Math.floor(Math.random() * TIME_MACHINE_SCENARIOS.length)];
      const rescueBot =
        BOT_OPPONENTS.find((b) => b.name === scenario.opponentName) ??
        matchOpponentByElo(scenario.opponentElo);
      onStartMatch({
        mode: 'timemachine',
        opponent: rescueBot,
        timeControl: activeTimeControl,
        playerColor: scenario.playerColor,
        initialFen: scenario.fen,
        briefing: scenario.briefing,
      });
      return;
    }

    if (mode === 'shadowclone' && chessDNA) {
      onStartMatch({
        mode: 'shadowclone',
        opponent: chessDNA.shadowBot,
        timeControl: activeTimeControl,
        playerColor: resolvedColor,
        briefing: `Shadow Clone Duel (${chessDNA.archetype}) · Faces an adaptive twin trained on your ${chessDNA.legendName} DNA.`,
      });
      return;
    }

    if (mode === 'asymmetric') {
      const preset = ASYMMETRIC_PRESETS.find((p) => p.id === selectedAsymId) ?? ASYMMETRIC_PRESETS[0];
      onStartMatch({
        mode: 'asymmetric',
        opponent: matchOpponentByElo(playerElo),
        timeControl: activeTimeControl,
        playerColor: preset.playerColor,
        initialFen: preset.fen,
        briefing: `${preset.title} — ${preset.description}`,
      });
      return;
    }

    const bot =
      mode === 'fog' || mode === 'blindfold' || mode === 'bounty' || mode === 'koth' || mode === 'threecheck'
        ? matchOpponentByElo(playerElo)
        : BOT_OPPONENTS.find((b) => b.id === selectedBotId) ?? BOT_OPPONENTS[2];

    onStartMatch({
      mode,
      opponent: bot,
      timeControl: activeTimeControl,
      playerColor: resolvedColor,
    });
  };

  const modeCards: { id: GameMode; label: string; sub: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'ranked', label: 'Brain-Matched', sub: 'Default · Auto ELO', icon: Brain },
    { id: 'shadowclone', label: 'Shadow Clone', sub: chessDNA ? `${chessDNA.archetype}` : 'Neural mirror bot', icon: Copy },
    { id: 'koth', label: 'King of the Hill', sub: 'Reach center 4 sq', icon: Crown },
    { id: 'threecheck', label: 'Three-Check', sub: '3 checks wins match', icon: Zap },
    { id: 'asymmetric', label: 'Asymmetric', sub: 'Custom army battles', icon: Swords },
    { id: 'gauntlet', label: 'Gauntlet Run', sub: '5-Stage Roguelite', icon: Flame },
    { id: 'fog', label: 'Fog of War', sub: 'Shadow vision board', icon: ShieldAlert },
    { id: 'blindfold', label: 'Blindfold Fade', sub: '2× Memory bonus', icon: EyeOff },
    { id: 'bounty', label: 'Bounty Hunt', sub: '2× Target capture', icon: Crosshair },
    { id: 'timemachine', label: 'Time-Machine', sub: playerRescue ? 'Fix your blunder' : 'Survive trap', icon: History },
    { id: 'casual', label: 'Computer Level', sub: '620 – 2450 ELO', icon: Cpu },
    { id: 'teaching', label: 'Guided Coach', sub: 'Live hints & eval', icon: GraduationCap },
  ];

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15, ease: 'easeOut' }}
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-[4px] flex items-end sm:items-center justify-center p-0 sm:p-4 gpu-layer"
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.985, transition: { duration: 0.13, ease: [0.4, 0, 1, 1] } }}
            transition={{ duration: 0.19, ease: [0.22, 1, 0.36, 1] }}
            style={{ willChange: 'transform, opacity' }}
            className="w-full max-w-[440px] max-h-[90vh] obsidian-glass-card border-t sm:border border-white/20 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden gpu-layer"
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 game-topbar">
              <div>
                <h2 className="font-display text-lg font-black text-white tracking-wide">Enter Arena</h2>
                <p className="text-xs font-extrabold text-zinc-300 mt-0.5">
                  Chess Score <span className="text-white font-mono-tabular font-black">{brainScore.toFixed(2)}</span> · {playerElo} ELO
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close match setup"
                className="w-10 h-10 rounded-xl bg-black/55 border border-white/20 flex items-center justify-center text-zinc-200 hover:text-white hover:bg-white/15 active:scale-95 transition-transform transition-colors duration-150"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar px-5 py-4 space-y-5">
              {searching ? (
                <div className="py-12 flex flex-col items-center justify-center text-center space-y-4">
                  <div className="w-16 h-16 rounded-full bg-white/10 border border-white/25 shadow-sm flex items-center justify-center relative">
                    <div className="w-10 h-10 rounded-full border border-white/45 animate-ping absolute opacity-40" />
                    <Brain className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <p className="text-sm font-black text-white">Calibrating Opponent</p>
                    <p className="text-xs font-extrabold text-zinc-300 mt-1">
                      {matchedBot
                        ? `Matched with ${matchedBot.name} (${matchedBot.elo} ELO)`
                        : `Matching to Chess Score ${brainScore.toFixed(2)}`}
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  {/* Play Mode Selector */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-xs font-black uppercase tracking-[0.14em] text-zinc-300">
                        Select Arena Mode
                      </p>
                      <button
                        type="button"
                        onClick={() => setMode('passplay')}
                        className={`text-xs font-black flex items-center gap-1 px-2.5 py-1 rounded-lg border active:scale-95 transition-transform transition-colors duration-150 ${
                          mode === 'passplay'
                            ? 'bg-white text-black border-white'
                            : 'bg-black/55 text-white border-white/20 hover:border-white/45'
                        }`}
                      >
                        <Users className="w-3 h-3" />
                        <span>Pass & Play</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {modeCards.map((item) => {
                        const Icon = item.icon;
                        const active = mode === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setMode(item.id)}
                            className={`flex items-center gap-2.5 p-2.5 rounded-2xl border text-left active:scale-[0.985] transition-transform transition-colors duration-150 ${
                              active
                                ? 'bg-white text-black border-white shadow-lg'
                                : 'bg-black/55 text-white border-white/16 hover:border-white/40'
                            }`}
                          >
                            <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-black' : 'text-zinc-300'}`} />
                            <div className="min-w-0">
                              <p className="text-xs font-black truncate">{item.label}</p>
                              <p className={`text-[10.5px] font-extrabold truncate ${active ? 'text-zinc-700' : 'text-zinc-300'}`}>
                                {item.sub}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Mode Brief for Special Modes */}
                  {(mode === 'gauntlet' ||
                    mode === 'fog' ||
                    mode === 'blindfold' ||
                    mode === 'bounty' ||
                    mode === 'timemachine' ||
                    mode === 'koth' ||
                    mode === 'threecheck' ||
                    mode === 'shadowclone' ||
                    mode === 'asymmetric') && (
                    <div className="bg-black/55 border border-white/16 rounded-2xl p-3 text-xs font-extrabold text-zinc-200 leading-relaxed space-y-2.5">
                      {mode === 'shadowclone' && chessDNA && (
                        <p>
                          <strong className="text-white">Shadow Clone ({chessDNA.shadowBot.elo} ELO):</strong>{' '}
                          Faces a calibrated twin built from your {chessDNA.archetype} profile and {chessDNA.legendName} ({chessDNA.legendSimilarity}%) tendency.
                        </p>
                      )}
                      {mode === 'koth' && (
                        <p>
                          <strong className="text-white">King of the Hill:</strong> Standard checkmate wins—or march your King safely onto any of the four central summit squares (d4, d5, e4, e5) to claim instant victory!
                        </p>
                      )}
                      {mode === 'threecheck' && (
                        <p>
                          <strong className="text-white">Three-Check Chaos:</strong> Deliver three legal checks to the enemy King at any point in the match to win immediately.
                        </p>
                      )}
                      {mode === 'asymmetric' && (
                        <div className="space-y-2">
                          <p>
                            <strong className="text-white">Asymmetric Clash:</strong> Choose an unconventional army preset against Black’s classical court.
                          </p>
                          <div className="grid grid-cols-2 gap-1.5">
                            {ASYMMETRIC_PRESETS.map((preset) => {
                              const picked = selectedAsymId === preset.id;
                              return (
                                <button
                                  key={preset.id}
                                  type="button"
                                  onClick={() => setSelectedAsymId(preset.id)}
                                  className={`p-2 rounded-xl border text-left active:scale-[0.98] transition-transform transition-colors duration-150 ${
                                    picked
                                      ? 'bg-white text-black border-white'
                                      : 'bg-black/60 text-white border-white/16 hover:border-white/40'
                                  }`}
                                >
                                  <span className="block text-[11px] font-black truncate">{preset.title}</span>
                                  <span className={`block text-[10px] font-extrabold truncate ${picked ? 'text-zinc-700' : 'text-zinc-300'}`}>
                                    {preset.subtitle}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                      {mode === 'gauntlet' && (
                        <p>
                          <strong className="text-white">Obsidian Gauntlet:</strong> Battle 5 escalating challengers. Each victory unlocks a draft of 3 roguelite tactical perks (Twin Knight Leap, Undo Shield, Rank-7 Ascension).
                        </p>
                      )}
                      {mode === 'fog' && (
                        <p>
                          <strong className="text-white">Fog of War:</strong> Squares beyond your piece vision remain veiled in pitch-black shadow. Advance pieces to illuminate enemy traps.
                        </p>
                      )}
                      {mode === 'blindfold' && (
                        <p>
                          <strong className="text-white">Blindfold Fadeout:</strong> Pieces morph into minimalist circles after move 6, then vanish completely for 3 moves. Win for a 2× Brain Score & ELO bonus.
                        </p>
                      )}
                      {mode === 'bounty' && (
                        <p>
                          <strong className="text-white">Bounty Hunt:</strong> One enemy officer is marked as the Obsidian Target. Capture it within 15 moves for a shatter strike and double ELO gain.
                        </p>
                      )}
                      {mode === 'timemachine' && (
                        <p>
                          <strong className="text-white">Time-Machine Rescue:</strong>{' '}
                          {playerRescue
                            ? `Drop back into your mistake (${playerRescue.mistakeSan} vs ${playerRescue.opponentName}) and prove you can survive or win.`
                            : 'Step into a razor-sharp Grandmaster defensive crisis and hold against the engine.'}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Computer Difficulty Roster with Head-to-Head Rivalries */}
                  {(mode === 'casual' || mode === 'teaching') && (
                    <div>
                      <p className="text-xs font-black uppercase tracking-[0.14em] text-zinc-300 mb-2">
                        Select Computer Level & Rivalry
                      </p>
                      <div className="space-y-1.5 max-h-48 overflow-y-auto no-scrollbar pr-0.5">
                        {BOT_OPPONENTS.map((bot) => {
                          const active = selectedBotId === bot.id;
                          const riv = botRivalries[bot.id];
                          const isNemesis = riv && riv.consecutiveLosses >= 2;
                          return (
                            <button
                              key={bot.id}
                              type="button"
                              onClick={() => setSelectedBotId(bot.id)}
                              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left active:scale-[0.985] transition-transform transition-colors duration-150 ${
                                active
                                  ? 'bg-white border-white text-black shadow-md'
                                  : 'bg-black/55 border-white/16 text-white hover:border-white/40'
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-black truncate">
                                  {bot.name}{' '}
                                  <span className={`font-extrabold ${active ? 'text-zinc-700' : 'text-zinc-300'}`}>
                                    · {bot.title}
                                  </span>
                                </p>
                                <p className={`text-[11px] font-extrabold truncate ${active ? 'text-zinc-700' : 'text-zinc-300'}`}>
                                  {bot.skillTier}
                                  {riv ? ` · ${riv.wins}W–${riv.losses}L` : ` · ${bot.style}`}
                                  {isNemesis ? ' · Nemesis' : ''}
                                </p>
                              </div>
                              <span className="text-xs font-mono-tabular font-black shrink-0 ml-3">
                                {bot.elo}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Timer Mode & Adjustable Durations */}
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <p className="text-xs font-black uppercase tracking-[0.14em] text-zinc-300">
                        Time Control
                      </p>
                      <button
                        type="button"
                        onClick={() => setUseCustomTime((v) => !v)}
                        className="text-xs text-white font-black underline underline-offset-4"
                      >
                        {useCustomTime ? 'Use Presets' : 'Custom Duration'}
                      </button>
                    </div>

                    {!useCustomTime ? (
                      <div className="grid grid-cols-3 gap-1.5">
                        {TIME_CONTROLS.map((tc) => {
                          const active = selectedTimeId === tc.id;
                          return (
                            <button
                              key={tc.id}
                              type="button"
                              onClick={() => setSelectedTimeId(tc.id)}
                              className={`py-2 px-2 rounded-xl border text-center active:scale-[0.97] transition-transform transition-colors duration-150 ${
                                active
                                  ? 'bg-white text-black border-white font-black shadow-md'
                                  : 'bg-black/55 text-white border-white/16 hover:border-white/40 font-extrabold'
                              }`}
                            >
                              <span className="block text-xs font-mono-tabular font-black">{tc.label}</span>
                              <span className={`block text-[10px] font-extrabold ${active ? 'text-zinc-700' : 'text-zinc-300'}`}>
                                {tc.category}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="bg-black/55 border border-white/16 rounded-2xl p-3.5 space-y-3">
                        <div>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="text-zinc-300 font-extrabold">Minutes per side</span>
                            <span className="font-mono-tabular text-white font-black">{customMinutes} min</span>
                          </div>
                          <input
                            type="range"
                            min={1}
                            max={60}
                            value={customMinutes}
                            onChange={(e) => setCustomMinutes(Number(e.target.value))}
                            className="w-full accent-white"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="text-zinc-300 font-extrabold">Increment per move</span>
                            <span className="font-mono-tabular text-white font-black">+{customIncrement} sec</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={30}
                            value={customIncrement}
                            onChange={(e) => setCustomIncrement(Number(e.target.value))}
                            className="w-full accent-white"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Side Preference */}
                  {mode !== 'passplay' && mode !== 'timemachine' && (
                    <div>
                      <p className="text-xs font-black uppercase tracking-[0.14em] text-zinc-300 mb-2">
                        Play As
                      </p>
                      <div className="grid grid-cols-3 gap-2">
                        {(
                          [
                            { id: 'w', label: 'White' },
                            { id: 'random', label: 'Random' },
                            { id: 'b', label: 'Black' },
                          ] as const
                        ).map((s) => (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => setColorPref(s.id)}
                            className={`py-2.5 rounded-xl border text-xs font-black active:scale-[0.97] transition-transform transition-colors duration-150 ${
                              colorPref === s.id
                                ? 'bg-white text-black border-white'
                                : 'bg-black/55 text-white border-white/16 hover:border-white/40'
                            }`}
                          >
                            {s.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* Footer CTA */}
            {!searching && (
              <div className="p-4 border-t border-white/14 bg-black/70">
                <button
                  type="button"
                  onClick={handleLaunch}
                  className="w-full h-12 rounded-2xl platinum-cta font-black text-sm hover:brightness-95 active:scale-[0.985] transition-transform transition-all duration-150"
                >
                  {mode === 'ranked'
                    ? 'Play Brain-Matched Game'
                    : mode === 'shadowclone'
                      ? 'Duel My Shadow Clone'
                      : mode === 'koth'
                        ? 'Enter King of the Hill'
                        : mode === 'threecheck'
                          ? 'Start Three-Check Battle'
                          : mode === 'asymmetric'
                            ? 'Launch Asymmetric Clash'
                            : mode === 'gauntlet'
                              ? 'Begin Gauntlet Run'
                              : mode === 'timemachine'
                                ? 'Enter Time-Machine'
                                : 'Launch Match'}
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
