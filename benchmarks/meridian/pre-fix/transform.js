/*
 * transform.js — the pipeline's transform step: decide which deals
 * count toward pipeline coverage. Coverage counts the open pipeline
 * plus closed-won deals.
 *
 * (As written by the delivering team. Closed-won deals are matched by
 * their CRM stage name, 'Closed Won'.)
 */
'use strict';

const OPEN_STAGES = ['Prospecting', 'Qualification', 'Proposal', 'Negotiation'];
const CLOSED_WON_STAGE = 'Closed Won';

function countsTowardCoverage(deal) {
  return OPEN_STAGES.indexOf(deal.stage) !== -1 || deal.stage === CLOSED_WON_STAGE;
}

function countedDeals(deals) {
  return deals.filter(countsTowardCoverage);
}

module.exports = { countedDeals, countsTowardCoverage, OPEN_STAGES, CLOSED_WON_STAGE };
