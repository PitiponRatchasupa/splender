import {expireTurn} from './engine.mjs';

export const TURN_MS = 60_000;
export const OFFLINE_MS = 12_000;

export function startTurn(game, now) {
  game.turnDeadline = game.rankings ? null : now + TURN_MS;
}

// Called both by the server ticker and before processing a player's request.
export function reconcileTurns(room, now, isOnline, allowOffline = true) {
  const game = room.game;
  if (!game || game.rankings) return false;
  let changed = false;
  if (!Number.isFinite(game.turnDeadline)) {
    startTurn(game, now);
    changed = true;
  }
  // Keep an unattended room from cycling through every round and ending the game.
  if (!game.players.some(p => isOnline(p.id))) return changed;
  for (let i = 0; i < game.players.length && !game.rankings; i++) {
    const id = game.players[game.turn].id;
    const offline = allowOffline && !isOnline(id);
    if (!offline && now < game.turnDeadline) break;
    expireTurn(game,offline ? 'offline' : 'timeout');
    startTurn(game, now);
    changed = true;
  }
  return changed;
}
