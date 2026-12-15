export const colors = ['jade', 'ruby', 'azure', 'amber'];
export const tokens = [...colors, 'gold'];
export const empty = () => Object.fromEntries(tokens.map(c => [c, 0]));
export function newGame(ids, random = Math.random) {
  const decks = [1, 2, 3].map(tier => {
    const cards = colors.flatMap((color, i) => Array.from({length: 5}, (_, j) => ({
      id: tier + '-' + i + '-' + j, tier, color, points: tier - 1 + (j >= 3 ? 1 : 0),
      cost: {[colors[(i + 1) % 4]]: tier + (j % 2), [colors[(i + 2 + (j % 2)) % 4]]: tier - (j === 2 ? 1 : 0)}
    })));
    for (let i = cards.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
  });
  return {
    bank: {...Object.fromEntries(colors.map(c => [c, ids.length + 2])), gold: 5},
    decks, market: decks.map(deck => deck.splice(0, 4)), turn: 0, version: 0, moves: 0,
    players: ids.map(id => ({id, gems: empty(), bonuses: empty(), reserved: [], owned: [], score: 0})),
    contracts: colors.map((c, i) => ({id: c, colors: [c, colors[(i + 1) % 4]], points: 3})),
    finalRound: false, rankings: null, last: null
  };
}
export function payment(player, card) {
  const use = empty();
  for (const c of colors) {
    const due = Math.max(0, (card.cost[c] ?? 0) - player.bonuses[c]);
    use[c] = Math.min(player.gems[c], due);
    use.gold += due - use[c];
  }
  return use;
}
export function legal(game) {
  if (game.rankings) return [];
  const p = game.players[game.turn];
  const total = Object.values(p.gems).reduce((a,b) => a+b,0);
  const actions = [];
  const available = colors.filter(c => game.bank[c]);
  const amount = Math.min(2, available.length, 9 - total);
  if (amount === 1) for (const c of available) actions.push({type:'collect', colors:[c]});
  if (amount === 2) available.forEach((c,i) => {
    for (const other of available.slice(i+1)) actions.push({type:'collect', colors:[c,other]});
  });
  for (const card of [...game.market.flat(), ...p.reserved]) {
    if (payment(p, card).gold <= p.gems.gold) actions.push({type:'buy', id:card.id});
  }
  if (p.reserved.length < 2) {
    for (const card of game.market.flat()) actions.push({type:'reserve', id:card.id});
    game.decks.forEach((deck,i) => { if (deck.length) actions.push({type:'blind', tier:i+1}); });
  }
  for (const c of tokens) if (p.gems[c]) actions.push({type:'return', color:c});
  if (!actions.length) actions.push({type:'pass'});
  return actions;
}
export function play(game, id, action, version) {
  if (game.rankings || game.players[game.turn].id !== id || game.version !== version) throw Error('ตาเล่นเปลี่ยนแล้ว');
  const key = ({type,id,tier,colors,color}) => JSON.stringify([type,id,tier,colors,color]);
  if (!legal(game).some(a => key(a) === key(action))) throw Error('การเล่นนี้ใช้ไม่ได้');
  const p = game.players[game.turn];
  const total = Object.values(p.gems).reduce((a,b) => a+b,0);
  const getCard = () => {
    for (const [i,row] of game.market.entries()) {
      const slot = row.findIndex(c => c.id === action.id);
      if (slot >= 0) {
        const card = row[slot];
        if (game.decks[i].length) row[slot] = game.decks[i].shift();
        else row.splice(slot,1);
        return card;
      }
    }
    return p.reserved.splice(p.reserved.findIndex(c => c.id === action.id),1)[0];
  };
  let paid = null;
  if (action.type === 'collect') for (const c of action.colors) { game.bank[c]--; p.gems[c]++; }
  if (action.type === 'return') { p.gems[action.color]--; game.bank[action.color]++; }
  if (action.type === 'reserve' || action.type === 'blind') {
    p.reserved.push(action.type === 'blind' ? game.decks[action.tier-1].shift() : getCard());
    if (game.bank.gold && total < 9) { game.bank.gold--; p.gems.gold++; }
  }
  if (action.type === 'buy') {
    const card = getCard();
    paid = payment(p,card);
    for (const c of tokens) { p.gems[c] -= paid[c]; game.bank[c] += paid[c]; }
    p.owned.push(card);
    p.bonuses[card.color]++;
    p.score += card.points;
    game.contracts = game.contracts.filter(contract => {
      if (!contract.colors.every(c => p.bonuses[c] >= 2)) return true;
      p.score += contract.points;
      return false;
    });
  }
  advance(game, {type:action.type, id, paid});
}

export function advance(game, last) {
  const p = game.players[game.turn];
  game.last = last;
  game.version++;
  game.moves++;
  game.finalRound ||= p.score >= 12;
  game.turn = (game.turn + 1) % game.players.length;
  if (game.turn === 0 && (game.finalRound || game.moves >= 45 * game.players.length)) {
    const sorted = game.players.map(p => ({id:p.id, score:p.score, cards:p.owned.length}))
      .sort((a,b) => b.score-a.score || a.cards-b.cards);
    game.rankings = sorted.map((p,i) => ({...p, rank:i+1}));
    for (let i=1; i<game.rankings.length; i++) {
      const a = game.rankings[i-1], b = game.rankings[i];
      if (a.score === b.score && a.cards === b.cards) b.rank = a.rank;
    }
  }
}


