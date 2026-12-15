'use strict';
// Claude for every duel game (games built on games/duel.js), found automatically.
const GAMES = require('../games');
const { makeDuelBot } = require('./duel');

module.exports = Object.fromEntries(Object.entries(GAMES).filter(([, g]) => g.duel).map(([type, g]) => [type, makeDuelBot(g)]));
