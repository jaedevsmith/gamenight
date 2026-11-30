'use strict';
// Monopoly Deal cards and set rules, shared by the server engine, Claude and the browser.
// 106 playing cards (the box's 4 quick-start cards left out): 20 money, 28 properties, 11 property
// wildcards, 34 actions, 13 rent cards. Card: { id, kind, value, ... } where kind is
// 'money' | 'property' | 'wild' | 'action' | 'rent'.
(function (root) {
  const COLORS = {
    brown: { name: 'Brown', size: 2, rent: [1, 2], hex: '#8a5a3b' },
    lightblue: { name: 'Light blue', size: 3, rent: [1, 2, 3], hex: '#8fd0ef' },
    pink: { name: 'Pink', size: 3, rent: [1, 2, 4], hex: '#d95b9b' },
    orange: { name: 'Orange', size: 3, rent: [1, 3, 5], hex: '#f0912e' },
    red: { name: 'Red', size: 3, rent: [2, 3, 6], hex: '#d93a32' },
    yellow: { name: 'Yellow', size: 3, rent: [2, 4, 6], hex: '#f2d230' },
    green: { name: 'Green', size: 3, rent: [2, 4, 7], hex: '#2e9b57' },
    darkblue: { name: 'Dark blue', size: 2, rent: [3, 8], hex: '#2a4fa8' },
    railroad: { name: 'Railroad', size: 4, rent: [1, 2, 3, 4], hex: '#2b2b2b' },
    utility: { name: 'Utility', size: 2, rent: [1, 2], hex: '#b9d98c' },
  };
  const ORDER = Object.keys(COLORS);
  const HOUSE = 3;
  const HOTEL = 4;
  const noBuildings = (c) => c === 'railroad' || c === 'utility';

  const ACTIONS = {
    dealbreaker: { name: 'Deal Breaker', value: 5, count: 2, text: 'Steal a complete set from any player, houses and hotels included.' },
    justsayno: { name: 'Just Say No', value: 4, count: 3, text: 'Stop an action played against you. Can be played against another Just Say No.' },
    slydeal: { name: 'Sly Deal', value: 3, count: 3, text: "Steal one property from any player. Not from a complete set." },
    forceddeal: { name: 'Forced Deal', value: 3, count: 3, text: "Swap one of your properties for one of someone else's. Not from a complete set." },
    debtcollector: { name: 'Debt Collector', value: 3, count: 3, text: 'One player pays you 5M.' },
    birthday: { name: "It's My Birthday", value: 2, count: 3, text: 'Everyone pays you 2M.' },
    passgo: { name: 'Pass Go', value: 1, count: 10, text: 'Draw 2 extra cards.' },
    house: { name: 'House', value: 3, count: 3, text: 'Add to a complete set (not railroads or utilities): +3M rent.' },
    hotel: { name: 'Hotel', value: 4, count: 2, text: 'Add to a complete set that has a house: +4M rent.' },
    doublerent: { name: 'Double the Rent', value: 1, count: 2, text: 'Play with a rent card to double it. Counts as one of your 3 plays.' },
  };

  const PROPS = {
    brown: ['Mediterranean Avenue', 'Baltic Avenue'],
    lightblue: ['Oriental Avenue', 'Vermont Avenue', 'Connecticut Avenue'],
    pink: ['St. Charles Place', 'Virginia Avenue', 'States Avenue'],
    orange: ['St. James Place', 'Tennessee Avenue', 'New York Avenue'],
    red: ['Kentucky Avenue', 'Indiana Avenue', 'Illinois Avenue'],
    yellow: ['Atlantic Avenue', 'Ventnor Avenue', 'Marvin Gardens'],
    green: ['Pacific Avenue', 'North Carolina Avenue', 'Pennsylvania Avenue'],
    darkblue: ['Park Place', 'Boardwalk'],
    railroad: ['Reading Railroad', 'Pennsylvania Railroad', 'B. & O. Railroad', 'Short Line'],
    utility: ['Electric Company', 'Water Works'],
  };
  const PROP_VALUE = { brown: 1, lightblue: 1, pink: 2, orange: 2, red: 3, yellow: 3, green: 4, darkblue: 4, railroad: 2, utility: 2 };

  function buildDeck() {
    const deck = [];
    let id = 0;
    const add = (c, n = 1) => { for (let k = 0; k < n; k++) deck.push({ id: id++, ...c }); };
    for (const [v, n] of [[1, 6], [2, 5], [3, 3], [4, 3], [5, 2], [10, 1]]) add({ kind: 'money', value: v }, n);
    for (const [color, names] of Object.entries(PROPS)) for (const name of names) add({ kind: 'property', color, colors: [color], name, value: PROP_VALUE[color] });
    for (const [colors, value, n] of [[['darkblue', 'green'], 4, 1], [['green', 'railroad'], 4, 1], [['utility', 'railroad'], 2, 1], [['lightblue', 'railroad'], 4, 1], [['lightblue', 'brown'], 1, 1], [['pink', 'orange'], 2, 2], [['red', 'yellow'], 3, 2], [ORDER, 0, 2]]) {
      add({ kind: 'wild', colors, value, name: colors.length > 2 ? 'Property wildcard (any color)' : `Wildcard: ${COLORS[colors[0]].name} / ${COLORS[colors[1]].name}` }, n);
    }
    for (const [action, a] of Object.entries(ACTIONS)) add({ kind: 'action', action, name: a.name, value: a.value }, a.count);
    for (const [colors, n] of [[['darkblue', 'green'], 2], [['red', 'yellow'], 2], [['pink', 'orange'], 2], [['lightblue', 'brown'], 2], [['railroad', 'utility'], 2]]) add({ kind: 'rent', colors, value: 1, name: `Rent: ${COLORS[colors[0]].name} / ${COLORS[colors[1]].name}` }, n);
    add({ kind: 'rent', colors: ORDER, value: 3, name: 'Rent: any color (one player)' }, 3);
    return deck;
  }

  // A set on the table: { color, cards: [card], house: card|null, hotel: card|null }.
  const realCount = (set) => set.cards.length;
  const isComplete = (set) => set.cards.length >= COLORS[set.color].size && set.cards.some((c) => c.kind === 'property' || c.colors.length === 2);
  function rentFor(set) {
    const n = Math.min(set.cards.length, COLORS[set.color].size);
    if (!n) return 0;
    let r = COLORS[set.color].rent[n - 1];
    if (isComplete(set)) r += (set.house ? HOUSE : 0) + (set.hotel ? HOTEL : 0);
    return r;
  }
  const completeColors = (sets) => [...new Set(sets.filter(isComplete).map((s) => s.color))];
  const canPay = (card) => card.value > 0; // the two any-color wildcards are worth nothing and can't pay a debt
  const cardsValue = (cards) => cards.reduce((a, c) => a + c.value, 0);

  const api = { COLORS, ORDER, ACTIONS, PROPS, HOUSE, HOTEL, noBuildings, buildDeck, isComplete, rentFor, completeColors, canPay, cardsValue, realCount };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.MonopolyDealRules = api;
})(typeof window !== 'undefined' ? window : globalThis);
