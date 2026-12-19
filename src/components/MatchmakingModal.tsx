import React, { useState } from 'react';
import {
  ArrowLeft,
  Brain,
  Cpu,
  Users,
  ShieldAlert,
  History,
  Flame,
  Crown,
  Zap,
  Sparkles,
  Compass,
  Trophy,
  Star,
  ChevronDown,
  Clock,
  Check,
} from 'lucide-react';
import { BOT_OPPONENTS, TIME_CONTROLS, matchOpponentByElo } from '../data/opponents';
import { OPENING_GUIDE_LINES, getOpeningById } from '../data/openings';
import { TIME_MACHINE_SCENARIOS } from '../data/puzzles';
import { findPlayerRescuePosition } from '../engine/chessAI';
import {
  BotOpponent,
  BotRivalry,
  ChessDNAProfile,
  GameMode,
  MatchRecord,
  OpeningMasteryEntry,
  PieceColor,
  TimeControl,
} from '../types/chess';

interface MatchmakingModalProps {
  playerElo: number;
  brainScore: number;
  currentTimeControl: TimeControl;
  matches: MatchRecord[];
  botRivalries?: Record<string, BotRivalry>;
  openingMastery?: Record<string, OpeningMasteryEntry>;
  cupWins?: number;
  bulletLadderBest?: number;
  chessDNA?: ChessDNAProfile;
  backLabel?: string;
  onClose: () => void;
  onStartMatch: (config: {
    mode: GameMode;
    opponent: BotOpponent;
    timeControl: TimeControl;
    playerColor: PieceColor;
    initialFen?: string;
    briefing?: string;
    openingId?: string;
  }) => void;
}

type ArenaPillar = 'ranked' | 'openinglab' | 'cup' | 'ladder' | 'gauntlet' | 'timemachine' | 'casual' | 'chaos';
type ChaosVariant = 'koth' | 'threecheck' | 'fog' | 'passplay';
type ModeCategory = 'classic' | 'tournaments' | 'training' | 'variants';
type TimeCategory = 'Bullet' | 'Blitz' | 'Rapid' | 'Classical' | 'Custom';

export const MatchmakingModal: React.FC<MatchmakingModalProps> = ({
  playerElo,
  brainScore,
  currentTimeControl,
  matches,
  botRivalries = {},
  openingMastery = {},
  cupWins = 0,
  bulletLadderBest = 0,
  chessDNA,
  backLabel = 'Dashboard',
  onClose,
  onStartMatch,
}) => {
  const [pillar, setPillar] = useState<ArenaPillar>('ranked');
  const [selectedOpeningId, setSelectedOpeningId] = useState<string>(OPENING_GUIDE_LINES[0].id);
  const [chaosVariant, setChaosVariant] = useState<ChaosVariant>('koth');
  const [guidedCoach, setGuidedCoach] = useState(false);
  const [selectedBotId, setSelectedBotId] = useState<string>(BOT_OPPONENTS[2].id);
  const [selectedTimeId, setSelectedTimeId] = useState<string>(currentTimeControl.id);
  const [useCustomTime, setUseCustomTime] = useState(false);
  const [customMinutes, setCustomMinutes] = useState<number>(5);
  const [customIncrement, setCustomIncrement] = useState<number>(3);
  const [colorPref, setColorPref] = useState<'w' | 'b' | 'random'>('w');
  const [searching, setSearching] = useState(false);
  const [matchedBot, setMatchedBot] = useState<BotOpponent | null>(null);
  const [openMenu, setOpenMenu] = useState<'none' | 'mode' | 'time'>('none');
  const [modeCategory, setModeCategory] = useState<ModeCategory>('classic');
  const [timeCategory, setTimeCategory] = useState<TimeCategory>(() => {
    if (currentTimeControl.category === 'Untimed') return 'Classical';
    return currentTimeControl.category;
  });

  const playerRescue = findPlayerRescuePosition(matches);

  const activeTimeControl: TimeControl = useCustomTime
    ? {
        id: `custom-${customMinutes}-${customIncrement}`,
        label: `${customMinutes}+${customIncrement}`,
        minutes: customMinutes,
        increment: customIncrement,
        category: customMinutes <= 2 ? 'Bullet' : customMinutes <= 5 ? 'Blitz' : 'Rapid',
      }
    : TIME_CONTROLS.find((t) => t.id === selectedTimeId) ?? TIME_CONTROLS[4];

  const resolveColor = (): PieceColor => {
    if (colorPref === 'random') return Math.random() > 0.5 ? 'w' : 'b';
    return colorPref;
  };

  const handleLaunch = () => {
    const resolvedColor = resolveColor();

    if (pillar === 'openinglab') {
      const opening = getOpeningById(selectedOpeningId);
      const untimedTc = TIME_CONTROLS.find((t) => t.minutes === 0) ?? {
        id: 'untimed-learning',
        label: 'Learning',
        category: 'Untimed' as const,
        minutes: 0,
        increment: 0,
      };
      const coachBot = BOT_OPPONENTS.find((b) => b.elo >= 1200 && b.elo <= 1550) ?? BOT_OPPONENTS[2];
      onStartMatch({
        mode: 'openinglab',
        opponent: coachBot,
        timeControl: untimedTc,
        playerColor: opening.playerColor,
        openingId: opening.id,
        briefing: `${opening.name} — Follow the golden dotted route or branch off to inspect live win %.`,
      });
      return;
    }

    if (pillar === 'ranked') {
      const matched = matchOpponentByElo(playerElo);
      setMatchedBot(matched);
      setSearching(true);
      window.setTimeout(() => {
        setSearching(false);
        setMatchedBot(null);
        onStartMatch({
          mode: 'ranked',
          opponent: matched,
          timeControl: activeTimeControl,
          playerColor: resolvedColor,
        });
      }, 420);
      return;
    }

    if (pillar === 'timemachine') {
      if (playerRescue) {
        const opp =
          BOT_OPPONENTS.find((b) => b.name === playerRescue.opponentName) ??
          matchOpponentByElo(playerElo);
        onStartMatch({
          mode: 'timemachine',
          opponent: opp,
          timeControl: activeTimeControl,
          playerColor: playerRescue.playerColor,
          initialFen: playerRescue.fen,
          briefing: `Rescue Mission vs ${playerRescue.opponentName}: try ${playerRescue.betterSan} instead of ${playerRescue.mistakeSan}.`,
        });
        return;
      }
      const fallback =
        TIME_MACHINE_SCENARIOS[Math.floor(Math.random() * TIME_MACHINE_SCENARIOS.length)];
      const opp = matchOpponentByElo(playerElo);
      onStartMatch({
        mode: 'timemachine',
        opponent: opp,
        timeControl: activeTimeControl,
        playerColor: fallback.playerColor,
        initialFen: fallback.fen,
        briefing: `${fallback.title} — ${fallback.briefing}`,
      });
      return;
    }

    if (pillar === 'cup') {
      const opp = matchOpponentByElo(playerElo);
      onStartMatch({
        mode: 'cup',
        opponent: opp,
        timeControl: activeTimeControl,
        playerColor: resolvedColor,
      });
      return;
    }

    if (pillar === 'ladder') {
      const bulletTc = TIME_CONTROLS.find((t) => t.id === 'bullet-1-0') ?? {
        id: 'bullet-1-0',
        label: '1 + 0',
        category: 'Bullet' as const,
        minutes: 1,
        increment: 0,
      };
      const startBot = [...BOT_OPPONENTS].sort((a, b) => a.elo - b.elo)[0];
      onStartMatch({
        mode: 'ladder',
        opponent: startBot,
        timeControl: bulletTc,
        playerColor: resolvedColor,
        briefing: `Bullet Ladder Rung 1 · 1+0 Escalation vs ${startBot.name} (${startBot.elo}). Win to climb.`,
      });
      return;
    }

    if (pillar === 'gauntlet') {
      const opp = matchOpponentByElo(playerElo);
      onStartMatch({
        mode: 'gauntlet',
        opponent: opp,
        timeControl: activeTimeControl,
        playerColor: resolvedColor,
      });
      return;
    }

    if (pillar === 'chaos') {
      const opp = matchOpponentByElo(playerElo);
      onStartMatch({
        mode: chaosVariant,
        opponent: opp,
        timeControl: activeTimeControl,
        playerColor: chaosVariant === 'passplay' ? 'w' : resolvedColor,
      });
      return;
    }

    // Master Duel (casual or guided teaching)
    const bot = BOT_OPPONENTS.find((b) => b.id === selectedBotId) ?? BOT_OPPONENTS[2];
    onStartMatch({
      mode: guidedCoach ? 'teaching' : 'casual',
      opponent: bot,
      timeControl: activeTimeControl,
      playerColor: resolvedColor,
    });
  };

  const pillars: {
    id: ArenaPillar;
    category: ModeCategory;
    label: string;
    sub: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'ranked', category: 'classic', label: 'Ranked Duel', sub: 'Brain-matched ELO & streaks', icon: Brain },
    { id: 'casual', category: 'classic', label: 'Master Duel', sub: '620–2450 ELO & rivalries', icon: Cpu },
    {
      id: 'cup',
      category: 'tournaments',
      label: '8-Bot Knockout Cup',
      sub: cupWins > 0 ? `QF → SF → Final · ${cupWins} ${cupWins === 1 ? 'Trophy' : 'Trophies'}` : 'Quarterfinal → Semifinal → Final',
      icon: Trophy,
    },
    {
      id: 'ladder',
      category: 'tournaments',
      label: 'Bullet Ladder (1+0)',
      sub: bulletLadderBest > 0 ? `Escalation run · Best ${bulletLadderBest} wins` : 'Win to climb stronger bots',
      icon: Zap,
    },
    { id: 'gauntlet', category: 'tournaments', label: 'Gauntlet Run', sub: '5-stage roguelite climb', icon: Flame },
    {
      id: 'openinglab',
      category: 'training',
      label: 'Opening Guide',
      sub: 'Golden dotted route · Mastery stars & win %',
      icon: Compass,
    },
    {
      id: 'timemachine',
      category: 'training',
      label: 'Time-Machine',
      sub: playerRescue ? 'Replay your worst blunder' : 'GM crisis rescue',
      icon: History,
    },
    { id: 'chaos', category: 'variants', label: 'Special Variants', sub: 'Hill · 3-Check · Fog · 2P', icon: Sparkles },
  ];

  const modeCategories: { id: ModeCategory; label: string }[] = [
    { id: 'classic', label: 'Classic' },
    { id: 'tournaments', label: 'Compete' },
    { id: 'training', label: 'Study' },
    { id: 'variants', label: 'Variants' },
  ];

  const timeCategories: { id: TimeCategory; label: string }[] = [
    { id: 'Bullet', label: 'Bullet' },
    { id: 'Blitz', label: 'Blitz' },
    { id: 'Rapid', label: 'Rapid' },
    { id: 'Classical', label: 'Slow' },
    { id: 'Custom', label: 'Custom' },
  ];

  const activePillar = pillars.find((p) => p.id === pillar) ?? pillars[0];
  const ActivePillarIcon = activePillar.icon;
  const visiblePillars = pillars.filter((p) => p.category === modeCategory);
  const visibleTimeControls = TIME_CONTROLS.filter((tc) =>
    timeCategory === 'Classical'
      ? tc.category === 'Classical' || tc.category === 'Untimed'
      : tc.category === timeCategory
  );

  const chaosOptions: {
    id: ChaosVariant;
    label: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'koth', label: 'King of the Hill', desc: 'March King onto d4–e5 to win.', icon: Crown },
    { id: 'threecheck', label: 'Three-Check', desc: 'Deliver 3 checks for instant victory.', icon: Zap },
    { id: 'fog', label: 'Fog of War', desc: 'Hidden enemy vision outside reach.', icon: ShieldAlert },
    { id: 'passplay', label: 'Local 2P', desc: 'Two players on one marble board.', icon: Users },
  ];

  return (
    <div className="flex flex-col h-full overflow-hidden bg-black/28">
      {/* Dedicated Top Header */}
      <div className="flex items-center justify-between px-4 py-3 game-topbar shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="flex items-center gap-1.5 text-xs font-bold text-zinc-200 hover:text-white min-h-[36px] px-2 -ml-2 rounded-lg active:scale-95 transition-transform duration-150"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{backLabel}</span>
        </button>
        <h2 className="font-display text-[17px] font-extrabold text-[#F5EBD4] tracking-wide">
          Enter Arena
        </h2>
        <div className="text-right shrink-0">
          <span className="text-[11px] font-mono-tabular font-bold text-[#E6C98E] block">
            {brainScore.toFixed(2)}
          </span>
          <span className="text-[9px] font-mono-tabular font-medium text-zinc-300 block">
            {playerElo} ELO
          </span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto no-scrollbar px-4 py-3 space-y-5">
        {searching ? (
          <div className="py-16 flex flex-col items-center justify-center text-center space-y-4">
            <div className="w-16 h-16 rounded-full bg-[#E5C98B]/15 shadow-sm flex items-center justify-center relative">
              <div className="w-10 h-10 rounded-full bg-[#E5C98B]/25 animate-ping absolute opacity-50" />
              <Brain className="w-6 h-6 text-[#E5C98B]" />
            </div>
            <div>
              <p className="text-sm font-bold text-white">Calibrating Opponent</p>
              <p className="text-xs font-medium text-zinc-300 mt-1">
                {matchedBot
                  ? `Matched with ${matchedBot.name} (${matchedBot.elo} ELO)`
                  : `Matching to Chess Score ${brainScore.toFixed(2)}`}
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Arena Mode Sub-Category Selector */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-zinc-300">
                  Arena Mode
                </p>
                {chessDNA && (
                  <span className="text-[10.5px] font-medium text-[#E5C98B]">
                    {chessDNA.archetype}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  setModeCategory(activePillar.category);
                  setOpenMenu((cur) => (cur === 'mode' ? 'none' : 'mode'));
                }}
                aria-expanded={openMenu === 'mode'}
                className={`w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl text-left active:scale-[0.985] transition-transform transition-colors duration-150 ${
                  openMenu === 'mode'
                    ? 'bg-[#EAD5A8] text-[#09090B] shadow-lg'
                    : 'luxury-card text-white hover:bg-black/75'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                      openMenu === 'mode' ? 'bg-black/12 text-[#09090B]' : 'bg-[#EAD5A8]/14 text-[#E5C98B]'
                    }`}
                  >
                    <ActivePillarIcon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-extrabold truncate">{activePillar.label}</p>
                    </div>
                    <p
                      className={`text-[11px] font-medium truncate ${
                        openMenu === 'mode' ? 'text-zinc-800' : 'text-zinc-300'
                      }`}
                    >
                      {activePillar.sub}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`text-[10.5px] font-bold ${
                      openMenu === 'mode' ? 'text-[#09090B]' : 'text-[#E5C98B]'
                    }`}
                  >
                    {openMenu === 'mode' ? 'Done' : 'Change'}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-200 ${
                      openMenu === 'mode' ? 'rotate-180 text-[#09090B]' : 'text-zinc-300'
                    }`}
                  />
                </div>
              </button>

              {openMenu === 'mode' && (
                <div className="luxury-card rounded-2xl p-2.5 space-y-2.5">
                  <div className="grid grid-cols-4 gap-1 bg-black/45 p-1 rounded-xl">
                    {modeCategories.map((cat) => {
                      const active = modeCategory === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setModeCategory(cat.id)}
                          className={`py-1.5 px-1 rounded-lg text-[10.5px] font-bold transition-colors duration-150 ${
                            active
                              ? 'bg-[#EAD5A8] text-[#09090B]'
                              : 'text-zinc-300 hover:text-white'
                          }`}
                        >
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-1.5">
                    {visiblePillars.map((item) => {
                      const Icon = item.icon;
                      const active = pillar === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setPillar(item.id);
                            setOpenMenu('none');
                          }}
                          className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left active:scale-[0.985] transition-transform transition-colors duration-150 ${
                            active
                              ? 'bg-[#EAD5A8] text-[#09090B] shadow-md'
                              : 'bg-black/40 text-white hover:bg-black/65'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Icon
                              className={`w-4 h-4 shrink-0 ${
                                active ? 'text-[#09090B]' : 'text-[#E5C98B]'
                              }`}
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold truncate">{item.label}</p>
                              <p
                                className={`text-[10.5px] font-medium truncate ${
                                  active ? 'text-zinc-800' : 'text-zinc-300'
                                }`}
                              >
                                {item.sub}
                              </p>
                            </div>
                          </div>
                          {active && <Check className="w-4 h-4 shrink-0 text-[#09090B]" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Opening Guide Repertoire Picker (Learning Only) */}
            {pillar === 'openinglab' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-zinc-300">
                    Choose Opening Path
                  </p>
                  <span className="text-[10.5px] font-medium text-[#E5C98B]">
                    Untimed · Switch anytime in-game
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {OPENING_GUIDE_LINES.map((op) => {
                    const active = selectedOpeningId === op.id;
                    const stars = openingMastery[op.id]?.stars ?? 0;
                    return (
                      <button
                        key={op.id}
                        type="button"
                        onClick={() => setSelectedOpeningId(op.id)}
                        className={`p-2.5 rounded-xl text-left active:scale-[0.98] transition-transform transition-colors duration-150 ${
                          active
                            ? 'bg-[#EAD5A8] text-[#09090B] shadow-md'
                            : 'luxury-card text-white hover:bg-black/75'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-bold truncate">{op.shortName}</span>
                          <span className="flex items-center gap-0.5 shrink-0">
                            {[1, 2, 3].map((n) => (
                              <Star
                                key={n}
                                className={`w-2.5 h-2.5 ${
                                  n <= stars
                                    ? active
                                      ? 'fill-[#09090B] text-[#09090B]'
                                      : 'fill-[#F5DE9F] text-[#F5DE9F]'
                                    : active
                                      ? 'text-black/25'
                                      : 'text-zinc-600'
                                }`}
                              />
                            ))}
                          </span>
                        </div>
                        <p
                          className={`text-[10px] font-medium mt-1 line-clamp-2 leading-snug ${
                            active ? 'text-zinc-800' : 'text-zinc-300'
                          }`}
                        >
                          {op.playerColor === 'w' ? 'White' : 'Black'} · {op.tagline}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Special Variants Sub-Grid */}
            {pillar === 'chaos' && (
              <div className="grid grid-cols-2 gap-2">
                {chaosOptions.map((opt) => {
                  const Icon = opt.icon;
                  const active = chaosVariant === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setChaosVariant(opt.id)}
                      className={`p-3 rounded-2xl text-left active:scale-[0.98] transition-transform transition-colors duration-150 space-y-1 ${
                        active
                          ? 'bg-[#EAD5A8] text-[#09090B] shadow-md'
                          : 'luxury-card text-white hover:bg-black/75'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#09090B]' : 'text-[#E5C98B]'}`} />
                        <span className="text-xs font-bold truncate">{opt.label}</span>
                      </div>
                      <p className={`text-[10.5px] font-medium leading-snug ${active ? 'text-zinc-800' : 'text-zinc-300'}`}>
                        {opt.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Master Duel Roster + Guided Coach Toggle */}
            {pillar === 'casual' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-zinc-300">
                    Choose Challenger
                  </p>
                  <button
                    type="button"
                    onClick={() => setGuidedCoach((v) => !v)}
                    className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition-colors ${
                      guidedCoach
                        ? 'bg-[#EAD5A8] text-[#09090B]'
                        : 'bg-black/55 text-zinc-200 hover:text-white'
                    }`}
                  >
                    {guidedCoach ? 'Guided Coach On' : 'Coach Off'}
                  </button>
                </div>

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
                        className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-left active:scale-[0.985] transition-transform transition-colors duration-150 ${
                          active
                            ? 'bg-[#EAD5A8] text-[#09090B] shadow-md'
                            : 'luxury-card text-white hover:bg-black/75'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate">
                            {bot.name}{' '}
                            <span className={`font-medium ${active ? 'text-zinc-700' : 'text-zinc-300'}`}>
                              · {bot.title}
                            </span>
                          </p>
                          <p className={`text-[11px] font-medium truncate ${active ? 'text-zinc-700' : 'text-zinc-300'}`}>
                            {bot.skillTier}
                            {riv ? ` · ${riv.wins}W–${riv.losses}L` : ` · ${bot.style}`}
                            {isNemesis ? ' · Wanted Nemesis' : ''}
                          </p>
                        </div>
                        <span className="text-xs font-mono-tabular font-bold shrink-0 ml-3">
                          {bot.elo}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Time Control Sub-Category Selector (hidden in untimed Opening Guide & 1+0 Bullet Ladder) */}
            {pillar !== 'openinglab' && pillar !== 'ladder' && (
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-zinc-300">
                  Time Control
                </p>

                <button
                  type="button"
                  onClick={() => {
                    if (useCustomTime) {
                      setTimeCategory('Custom');
                    } else if (activeTimeControl.category === 'Untimed') {
                      setTimeCategory('Classical');
                    } else {
                      setTimeCategory(activeTimeControl.category);
                    }
                    setOpenMenu((cur) => (cur === 'time' ? 'none' : 'time'));
                  }}
                  aria-expanded={openMenu === 'time'}
                  className={`w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-2xl text-left active:scale-[0.985] transition-transform transition-colors duration-150 ${
                    openMenu === 'time'
                      ? 'bg-[#EAD5A8] text-[#09090B] shadow-lg'
                      : 'luxury-card text-white hover:bg-black/75'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        openMenu === 'time' ? 'bg-black/12 text-[#09090B]' : 'bg-[#EAD5A8]/14 text-[#E5C98B]'
                      }`}
                    >
                      <Clock className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-mono-tabular font-extrabold truncate">
                        {activeTimeControl.label}
                      </p>
                      <p
                        className={`text-[11px] font-medium truncate ${
                          openMenu === 'time' ? 'text-zinc-800' : 'text-zinc-300'
                        }`}
                      >
                        {useCustomTime ? 'Custom duration' : activeTimeControl.category}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`text-[10.5px] font-bold ${
                        openMenu === 'time' ? 'text-[#09090B]' : 'text-[#E5C98B]'
                      }`}
                    >
                      {openMenu === 'time' ? 'Done' : 'Change'}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 transition-transform duration-200 ${
                        openMenu === 'time' ? 'rotate-180 text-[#09090B]' : 'text-zinc-300'
                      }`}
                    />
                  </div>
                </button>

                {openMenu === 'time' && (
                  <div className="luxury-card rounded-2xl p-2.5 space-y-2.5">
                    <div className="grid grid-cols-5 gap-1 bg-black/45 p-1 rounded-xl">
                      {timeCategories.map((cat) => {
                        const active = timeCategory === cat.id;
                        return (
                          <button
                            key={cat.id}
                            type="button"
                            onClick={() => {
                              setTimeCategory(cat.id);
                              if (cat.id === 'Custom') {
                                setUseCustomTime(true);
                              }
                            }}
                            className={`py-1.5 px-1 rounded-lg text-[10px] font-bold transition-colors duration-150 ${
                              active
                                ? 'bg-[#EAD5A8] text-[#09090B]'
                                : 'text-zinc-300 hover:text-white'
                            }`}
                          >
                            {cat.label}
                          </button>
                        );
                      })}
                    </div>

                    {timeCategory !== 'Custom' ? (
                      <div className={`grid gap-1.5 ${visibleTimeControls.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
                        {visibleTimeControls.map((tc) => {
                          const active = !useCustomTime && selectedTimeId === tc.id;
                          return (
                            <button
                              key={tc.id}
                              type="button"
                              onClick={() => {
                                setUseCustomTime(false);
                                setSelectedTimeId(tc.id);
                                setOpenMenu('none');
                              }}
                              className={`py-2.5 px-2 rounded-xl text-center active:scale-[0.97] transition-transform transition-colors duration-150 ${
                                active
                                  ? 'bg-[#EAD5A8] text-[#09090B] font-bold shadow-md'
                                  : 'bg-black/40 text-white hover:bg-black/65 font-medium'
                              }`}
                            >
                              <span className="block text-xs font-mono-tabular font-bold">
                                {tc.label}
                              </span>
                              <span
                                className={`block text-[10px] font-medium ${
                                  active ? 'text-zinc-800' : 'text-zinc-300'
                                }`}
                              >
                                {tc.category}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="bg-black/40 rounded-xl p-3 space-y-3">
                        <div>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="text-zinc-300 font-medium">Minutes per side</span>
                            <span className="font-mono-tabular text-[#E5C98B] font-bold">
                              {customMinutes} min
                            </span>
                          </div>
                          <input
                            type="range"
                            min={1}
                            max={60}
                            value={customMinutes}
                            onChange={(e) => {
                              setUseCustomTime(true);
                              setCustomMinutes(Number(e.target.value));
                            }}
                            className="w-full accent-[#DFC083]"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-xs mb-1">
                            <span className="text-zinc-300 font-medium">Increment per move</span>
                            <span className="font-mono-tabular text-[#E5C98B] font-bold">
                              +{customIncrement} sec
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={30}
                            value={customIncrement}
                            onChange={(e) => {
                              setUseCustomTime(true);
                              setCustomIncrement(Number(e.target.value));
                            }}
                            className="w-full accent-[#DFC083]"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setUseCustomTime(true);
                            setOpenMenu('none');
                          }}
                          className="w-full py-2 rounded-lg bg-[#EAD5A8] text-[#09090B] text-xs font-bold active:scale-[0.985] transition-transform duration-150"
                        >
                          Use {customMinutes}+{customIncrement}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Side Preference */}
            {!(pillar === 'chaos' && chaosVariant === 'passplay') &&
              pillar !== 'timemachine' &&
              pillar !== 'openinglab' && (
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-zinc-300 mb-2">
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
                        className={`py-2.5 rounded-xl text-xs font-bold active:scale-[0.97] transition-transform transition-colors duration-150 ${
                          colorPref === s.id
                            ? 'bg-[#EAD5A8] text-[#09090B] shadow-md'
                            : 'luxury-card text-white hover:bg-black/75'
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
        <div className="p-4 bg-black/40 shrink-0">
          <button
            type="button"
            onClick={handleLaunch}
            className="w-full h-12 rounded-2xl platinum-cta font-bold text-sm hover:brightness-105 active:scale-[0.985] transition-transform transition-all duration-150"
          >
            {pillar === 'ranked'
              ? 'Play Ranked Match'
              : pillar === 'openinglab'
                ? `Learn ${getOpeningById(selectedOpeningId).name}`
                : pillar === 'cup'
                  ? 'Enter Knockout Cup'
                  : pillar === 'ladder'
                    ? 'Start Bullet Ladder (1+0)'
                    : pillar === 'gauntlet'
                      ? 'Begin Gauntlet Run'
                      : pillar === 'timemachine'
                        ? 'Launch Time-Machine'
                        : pillar === 'chaos'
                          ? `Play ${chaosOptions.find((o) => o.id === chaosVariant)?.label ?? 'Variant'}`
                          : 'Start Master Duel'}
          </button>
        </div>
      )}
    </div>
  );
};
