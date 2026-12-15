'use strict';
// The Scrabble word list: ENABLE (Enhanced North American Benchmark LExicon, public domain; the list
// Words With Friends started from), 2-15 letters, plus a handful of newer two-letter words most
// players expect: QI, ZA, KI, OI, OK, EW. Loaded on first use; the prefixes (only Claude needs them)
// are built the first time Claude plays.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

let words = null;
let prefixes = null;

function load() {
  if (!words) words = new Set(zlib.gunzipSync(fs.readFileSync(path.join(__dirname, 'scrabble-words.txt.gz'))).toString('utf8').split('\n').filter(Boolean));
  return words;
}
const isWord = (w) => load().has(String(w).toLowerCase());
function isPrefix(p) {
  if (!prefixes) {
    prefixes = new Set();
    for (const w of load()) for (let i = 1; i < w.length; i++) prefixes.add(w.slice(0, i));
  }
  return prefixes.has(p);
}
const size = () => load().size;

const all = () => load();

module.exports = { isWord, isPrefix, size, all };
