/*
 * seed.js — generates data/deals.json for the planted-bug pipeline.
 *
 * Deterministic (fixed-seed PRNG) and exact: amounts are produced by
 * scaling random weights to each group's target total, so the group
 * sums land on the incident's numbers to the dollar —
 *
 *   stage "Closed-Won" (the renamed value): 41 deals,    $500,000
 *   everything the buggy pipeline counts:                $2,900,000
 *   all deals counted (the correct figure):              $3,400,000
 *   quota:                                               $1,000,000
 *
 * Run:  node seed.js     (from src/pipeline-target/)
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

/* mulberry32 — tiny deterministic PRNG, fixed seed so the fixture
 * never drifts between runs. */
function prng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = prng(20261020);

const ACCOUNTS = [
  'Aldergrove Logistics', 'Beacon Hill Clinics', 'Bluepine Retail Group',
  'Cascadia Foods', 'Copperline Manufacturing', 'Dunmore Hotels',
  'Eastvale Financial', 'Fernbrook Media', 'Granite Peak Energy',
  'Harborlight Shipping', 'Ironbridge Construction', 'Juniper Health',
  'Kestrel Aviation', 'Lakeshore Education', 'Maple & Main Stores',
  'Northbeam Insurance', 'Oakridge Automotive', 'Pinnacle Legal',
  'Quarry Road Brewing', 'Redwood Senior Living', 'Silverline Telecom',
  'Tamarack Outdoor', 'Union Pacific Freight', 'Verdant Agriculture',
  'Westfield Grocers', 'Yellowpine Lumber', 'Zephyr Wind Systems',
  'Alto Mesa Mining', 'Brightpath Software', 'Cedar Court Realty',
  'Delta Pier Imports', 'Elm Street Pharmacy', 'Foxglove Cosmetics',
  'Goldenrod Solar', 'Highline Fitness', 'Indigo Textiles',
  'Jetstream Travel', 'Keystone Bakeries', 'Longview Paper',
  'Marigold Events', 'Nightjar Security', 'Osprey Marine',
  'Prairie State Bank', 'Quartzite Glass', 'Riverbend Brewing',
  'Stonehaven Dental', 'Trailhead Coffee', 'Umbria Vineyards',
  'Vantage Point Media', 'Willow Creek Farms', 'Xenia Robotics',
  'Yarrow Publishing', 'Zenith Optics', 'Anchor Bay Fisheries',
  'Birchwood Furniture', 'Cobalt Data Services', 'Driftwood Resorts',
  'Emberline Steel', 'Fairhaven Books', 'Glacier Peak Outfitters'
];

/* Split `total` across `count` deals: random weights in [0.5, 1.5),
 * scaled and rounded, with the rounding remainder folded into the
 * largest deal so the group sum is exact. */
function splitAmounts(count, total) {
  const weights = [];
  let wsum = 0;
  for (let i = 0; i < count; i++) {
    const w = 0.5 + rand();
    weights.push(w);
    wsum += w;
  }
  const amounts = weights.map((w) => Math.max(1000, Math.round((w / wsum) * total)));
  let diff = total - amounts.reduce((a, b) => a + b, 0);
  const largest = amounts.indexOf(Math.max(...amounts));
  amounts[largest] += diff;
  return amounts;
}

function randomDate(startIso, endIso) {
  const start = Date.parse(startIso);
  const end = Date.parse(endIso);
  const t = start + Math.floor(rand() * (end - start));
  return new Date(t).toISOString().slice(0, 10);
}

const OPEN_STAGES = ['Prospecting', 'Qualification', 'Proposal', 'Negotiation'];

const groups = [
  { stage: 'Closed-Won', count: 41, total: 500000, from: '2026-09-01', to: '2026-10-19' },
  { stage: 'Closed Won', count: 24, total: 1150000, from: '2026-09-01', to: '2026-10-31' },
  { stage: null, count: 23, total: 1750000, from: '2026-11-02', to: '2026-12-31' } // open stages
];

const deals = [];
let n = 0;
for (const g of groups) {
  const amounts = splitAmounts(g.count, g.total);
  for (let i = 0; i < g.count; i++) {
    n += 1;
    deals.push({
      id: 'DEAL-' + (1000 + n),
      account: ACCOUNTS[Math.floor(rand() * ACCOUNTS.length)],
      stage: g.stage || OPEN_STAGES[Math.floor(rand() * OPEN_STAGES.length)],
      amount: amounts[i],
      closeDate: randomDate(g.from, g.to)
    });
  }
}
deals.sort((a, b) => (a.closeDate < b.closeDate ? -1 : a.closeDate > b.closeDate ? 1 : a.id < b.id ? -1 : 1));

const out = path.join(__dirname, 'data', 'deals.json');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(deals, null, 2) + '\n');

const sum = (list) => list.reduce((a, d) => a + d.amount, 0);
const renamed = deals.filter((d) => d.stage === 'Closed-Won');
console.log(`wrote ${deals.length} deals to data/deals.json`);
console.log(`  "Closed-Won" deals: ${renamed.length}, sum $${sum(renamed).toLocaleString('en-US')}`);
console.log(`  all deals total: $${sum(deals).toLocaleString('en-US')}`);
