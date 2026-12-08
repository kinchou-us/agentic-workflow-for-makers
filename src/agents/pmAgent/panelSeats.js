/*
 * panelSeats.js — the IntentGate panel's four scoring seats, as data
 * for Act 1's pre-gate (stage 6) and scoring panel (stage 7), shared
 * by both — data, not a stage itself. (IntentGate Standard
 * v1.2, "The panel"). Each seat is one sealed mind call: its prompt
 * is the shared panel skeleton plus its own lens file, the frozen
 * evidence, and the package — nothing else, and never another seat's
 * answer.
 *
 * Plain node, no dependencies.
 */
'use strict';

var SEAT_DEFINITIONS = [
  {
    callId: 'seat-strategy',
    seatName: 'PM — Strategy',
    promptFileName: 'panel-strategy.md'
  },
  {
    callId: 'seat-delivery',
    seatName: 'PM — Delivery',
    promptFileName: 'panel-delivery.md'
  },
  {
    callId: 'seat-customer-advocate',
    seatName: 'PM — Customer Advocate',
    promptFileName: 'panel-customer-advocate.md'
  },
  {
    callId: 'seat-customer-persona',
    seatName: 'Customer Persona',
    promptFileName: 'panel-customer-persona.md'
  }
];

module.exports = {
  SEAT_DEFINITIONS: SEAT_DEFINITIONS
};
