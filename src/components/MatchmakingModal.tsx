import React, { useState } from 'react';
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

  if (!isOpen) return null;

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
      }, 750);
      return;
    }

    if (mode === 'gauntlet') {
      // Stage 1 starts slightly below player ELO and escalates over 5 battles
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
    <div className="fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="w-full max-w-[440px] max-h-[90vh] bg-[#F5F5F7] border-t sm:border border-black/15 rounded-t-3xl sm:rounded-3xl flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 bg-white border-b border-black/12">
          <div>
            <h2 className="text-base font-semibold text-black tracking-tight">Start Match</h2>
            <p className="text-xs text-zinc-500">
              Brain Score <span className="text-black font-mono-tabular font-semibold">{brainScore.toFixed(2)}</span> · {playerElo} ELO
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close match setup"
            className="w-10 h-10 rounded-xl flex items-center justify-center text-zinc-600 hover:text-black hover:bg-black/5 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar px-5 py-4 space-y-5">
          {searching ? (
            <div className="py-12 flex flex-col items-center justify-center text-center space-y-4">
              <div className="w-16 h-16 rounded-full bg-white border border-black/15 shadow-sm flex items-center justify-center relative">
                <div className="w-10 h-10 rounded-full border border-black/30 animate-ping absolute opacity-35" />
                <Brain className="w-6 h-6 text-black" />
              </div>
              <div>
                <p className="text-sm font-medium text-black">Calibrating Opponent</p>
                <p className="text-xs text-zinc-500 mt-1">
                  {matchedBot
                    ? `Matched with ${matchedBot.name} (${matchedBot.elo} ELO)`
                    : `Matching to Brain Score ${brainScore.toFixed(2)}`}
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Play Mode Selector */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <p className="text-xs font-medium text-zinc-500">Select Arena Mode</p>
                  <button
                    type="button"
                    onClick={() => setMode('passplay')}
                    className={`text-xs font-medium flex items-center gap-1 px-2 py-0.5 rounded-lg border transition-colors ${
                      mode === 'passplay'
                        ? 'bg-black text-white border-black'
                        : 'bg-white text-zinc-700 border-black/12 hover:border-black/35'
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
                        className={`flex items-center gap-2.5 p-2.5 rounded-2xl border text-left transition-all ${
                          active
                            ? 'bg-black text-white border-black shadow-md'
                            : 'bg-white text-black border-black/12 hover:border-black/35'
                        }`}
                      >
                        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-zinc-500'}`} />
                        <div className="min-w-0">
                          <p className="text-xs font-medium truncate">{item.label}</p>
                          <p className={`text-[10.5px] truncate ${active ? 'text-zinc-300' : 'text-zinc-500'}`}>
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
                <div className="bg-white border border-black/15 rounded-2xl p-3 text-xs text-zinc-700 leading-relaxed space-y-2.5">
                  {mode === 'shadowclone' && chessDNA && (
                    <p>
                      <strong className="text-black">Shadow Clone ({chessDNA.shadowBot.elo} ELO):</strong>{' '}
                      Faces a calibrated twin built from your {chessDNA.archetype} profile and {chessDNA.legendName} ({chessDNA.legendSimilarity}%) tendency.
                    </p>
                  )}
                  {mode === 'koth' && (
                    <p>
                      <strong className="text-black">King of the Hill:</strong> Standard checkmate wins—or march your King safely onto any of the four central summit squares (d4, d5, e4, e5) to claim instant victory!
                    </p>
                  )}
                  {mode === 'threecheck' && (
                    <p>
                      <strong className="text-black">Three-Check Chaos:</strong> Deliver three legal checks to the enemy King at any point in the match to win immediately.
                    </p>
                  )}
                  {mode === 'asymmetric' && (
                    <div className="space-y-2">
                      <p>
                        <strong className="text-black">Asymmetric Clash:</strong> Choose an unconventional army preset against Black’s classical court.
                      </p>
                      <div className="grid grid-cols-2 gap-1.5">
                        {ASYMMETRIC_PRESETS.map((preset) => {
                          const picked = selectedAsymId === preset.id;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              onClick={() => setSelectedAsymId(preset.id)}
                              className={`p-2 rounded-xl border text-left transition-all ${
                                picked
                                  ? 'bg-black text-white border-black'
                                  : 'bg-[#F5F5F7] text-black border-black/10 hover:border-black/35'
                              }`}
                            >
                              <span className="block text-[11px] font-bold truncate">{preset.title}</span>
                              <span className={`block text-[10px] truncate ${picked ? 'text-zinc-300' : 'text-zinc-500'}`}>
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
                      <strong className="text-black">Obsidian Gauntlet:</strong> Battle 5 escalating challengers. Each victory unlocks a draft of 3 roguelite tactical perks (Twin Knight Leap, Undo Shield, Rank-7 Ascension).
                    </p>
                  )}
                  {mode === 'fog' && (
                    <p>
                      <strong className="text-black">Fog of War:</strong> Squares beyond your piece vision remain veiled in pitch-black shadow. Advance pieces to illuminate enemy traps.
                    </p>
                  )}
                  {mode === 'blindfold' && (
                    <p>
                      <strong className="text-black">Blindfold Fadeout:</strong> Pieces morph into minimalist circles after move 6, then vanish completely for 3 moves. Win for a 2× Brain Score & ELO bonus.
                    </p>
                  )}
                  {mode === 'bounty' && (
                    <p>
                      <strong className="text-black">Bounty Hunt:</strong> One enemy officer is marked as the Obsidian Target. Capture it within 15 moves for a shatter strike and double ELO gain.
                    </p>
                  )}
                  {mode === 'timemachine' && (
                    <p>
                      <strong className="text-black">Time-Machine Rescue:</strong>{' '}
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
                  <p className="text-xs font-medium text-zinc-500 mb-2">Select Computer Level & Rivalry</p>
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
                          className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-left transition-all ${
                            active
                              ? 'bg-black border-black text-white shadow-sm'
                              : 'bg-white border-black/12 text-black hover:border-black/35'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-medium truncate">
                              {bot.name}{' '}
                              <span className={`font-normal ${active ? 'text-zinc-300' : 'text-zinc-500'}`}>
                                · {bot.title}
                              </span>
                            </p>
                            <p className={`text-[11px] truncate ${active ? 'text-zinc-400' : 'text-zinc-500'}`}>
                              {bot.skillTier}
                              {riv ? ` · ${riv.wins}W–${riv.losses}L` : ` · ${bot.style}`}
                              {isNemesis ? ' · Nemesis' : ''}
                            </p>
                          </div>
                          <span className="text-xs font-mono-tabular font-semibold shrink-0 ml-3">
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
                  <p className="text-xs font-medium text-zinc-500">Time Control</p>
                  <button
                    type="button"
                    onClick={() => setUseCustomTime((v) => !v)}
                    className="text-xs text-black font-medium underline underline-offset-4"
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
                          className={`py-2 px-2 rounded-xl border text-center transition-all ${
                            active
                              ? 'bg-black text-white border-black font-medium shadow-sm'
                              : 'bg-white text-black border-black/12 hover:border-black/35'
                          }`}
                        >
                          <span className="block text-xs font-mono-tabular">{tc.label}</span>
                          <span className={`block text-[10px] ${active ? 'text-zinc-300' : 'text-zinc-500'}`}>
                            {tc.category}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="bg-white border border-black/12 rounded-2xl p-3.5 space-y-3">
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-zinc-500">Minutes per side</span>
                        <span className="font-mono-tabular text-black font-medium">{customMinutes} min</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={60}
                        value={customMinutes}
                        onChange={(e) => setCustomMinutes(Number(e.target.value))}
                        className="w-full accent-black"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-zinc-500">Increment per move</span>
                        <span className="font-mono-tabular text-black font-medium">+{customIncrement} sec</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={30}
                        value={customIncrement}
                        onChange={(e) => setCustomIncrement(Number(e.target.value))}
                        className="w-full accent-black"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Side Preference */}
              {mode !== 'passplay' && mode !== 'timemachine' && (
                <div>
                  <p className="text-xs font-medium text-zinc-500 mb-2">Play As</p>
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
                        className={`py-2.5 rounded-xl border text-xs font-medium transition-all ${
                          colorPref === s.id
                            ? 'bg-black text-white border-black'
                            : 'bg-white text-black border-black/12 hover:border-black/35'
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
          <div className="p-4 border-t border-black/12 bg-white">
            <button
              type="button"
              onClick={handleLaunch}
              className="w-full h-12 rounded-2xl obsidian-cta text-white font-medium text-sm hover:opacity-95 active:scale-[0.99] transition-all"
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
      </div>
    </div>
  );
};
