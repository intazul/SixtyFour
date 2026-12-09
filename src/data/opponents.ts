import { BotOpponent, TimeControl } from '../types/chess';

export const TIME_CONTROLS: TimeControl[] = [
  { id: 'bullet-1-0', label: '1 + 0', category: 'Bullet', minutes: 1, increment: 0 },
  { id: 'bullet-2-1', label: '2 + 1', category: 'Bullet', minutes: 2, increment: 1 },
  { id: 'blitz-3-0', label: '3 + 0', category: 'Blitz', minutes: 3, increment: 0 },
  { id: 'blitz-3-2', label: '3 + 2', category: 'Blitz', minutes: 3, increment: 2 },
  { id: 'blitz-5-0', label: '5 + 0', category: 'Blitz', minutes: 5, increment: 0 },
  { id: 'rapid-10-0', label: '10 + 0', category: 'Rapid', minutes: 10, increment: 0 },
  { id: 'rapid-15-10', label: '15 + 10', category: 'Rapid', minutes: 15, increment: 10 },
  { id: 'classical-30-0', label: '30 + 0', category: 'Classical', minutes: 30, increment: 0 },
  { id: 'untimed', label: 'Untimed', category: 'Untimed', minutes: 0, increment: 0 },
];

export const BOT_OPPONENTS: BotOpponent[] = [
  {
    id: 'bot-600',
    name: 'Clara Vance',
    title: 'Novice',
    elo: 620,
    style: 'Direct & Curious',
    description: 'Focuses on basic captures and forward pawn pushes, occasionally overlooking forks.',
    skillTier: 'Beginner',
    depth: 1,
    blunderRate: 0.32,
    bookDepth: 2,
  },
  {
    id: 'bot-850',
    name: 'Julian Voss',
    title: 'Club Apprentice',
    elo: 860,
    style: 'Solid Fundamentals',
    description: 'Develops knights and bishops early but can miss two-move tactical combinations.',
    skillTier: 'Beginner',
    depth: 2,
    blunderRate: 0.22,
    bookDepth: 3,
  },
  {
    id: 'bot-1050',
    name: 'Elena Rostova',
    title: 'Club Regular',
    elo: 1060,
    style: 'Balanced Classical',
    description: 'Castles promptly, guards central pawns, and punishes undefended pieces.',
    skillTier: 'Intermediate',
    depth: 2,
    blunderRate: 0.14,
    bookDepth: 4,
  },
  {
    id: 'bot-1280',
    name: 'Marcus Thorne',
    title: 'Tactical Striker',
    elo: 1280,
    style: 'Sharp & Aggressive',
    description: 'Hunts for pins, skewers, and open-file rook pressure in the middlegame.',
    skillTier: 'Intermediate',
    depth: 2,
    blunderRate: 0.08,
    bookDepth: 5,
  },
  {
    id: 'bot-1520',
    name: 'Soren Lindqvist',
    title: 'Candidate',
    elo: 1520,
    style: 'Positional Control',
    description: 'Values knight outposts, bishop pairs, and clean endgame pawn structures.',
    skillTier: 'Advanced',
    depth: 3,
    blunderRate: 0.05,
    bookDepth: 6,
  },
  {
    id: 'bot-1760',
    name: 'Nadia Al-Mansoor',
    title: 'FIDE Master',
    elo: 1760,
    style: 'Dynamic Counterplay',
    description: 'Fluidly transitions from quiet maneuvering into decisive kingside attacks.',
    skillTier: 'Advanced',
    depth: 3,
    blunderRate: 0.025,
    bookDepth: 8,
  },
  {
    id: 'bot-1980',
    name: 'Viktor Korsakov',
    title: 'International Master',
    elo: 1980,
    style: 'Iron Defense',
    description: 'Relentless calculation and fortress-like defensive precision under pressure.',
    skillTier: 'Pro',
    depth: 3,
    blunderRate: 0.01,
    bookDepth: 10,
  },
  {
    id: 'bot-2220',
    name: 'Aria Chen',
    title: 'Grandmaster',
    elo: 2220,
    style: 'Universal Mastery',
    description: 'Deep theoretical preparation paired with clinical endgame conversion.',
    skillTier: 'Pro',
    depth: 4,
    blunderRate: 0,
    bookDepth: 12,
  },
  {
    id: 'bot-2450',
    name: 'Obsidian Apex',
    title: 'Super GM',
    elo: 2450,
    style: 'Pure Precision',
    description: 'Maximum offline engine calculation with zero intentional inaccuracies.',
    skillTier: 'Pro',
    depth: 4,
    blunderRate: 0,
    bookDepth: 14,
  },
];

export function matchOpponentByElo(playerElo: number): BotOpponent {
  const candidates = BOT_OPPONENTS.filter((b) => Math.abs(b.elo - playerElo) <= 220);
  if (candidates.length > 0) {
    return candidates[Math.floor(Math.random() * candidates.length)];
  }
  return BOT_OPPONENTS.reduce((closest, curr) =>
    Math.abs(curr.elo - playerElo) < Math.abs(closest.elo - playerElo) ? curr : closest
  );
}
