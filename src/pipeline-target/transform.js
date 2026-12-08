/*
 * transform.js — the pipeline's transform step: decide which deals
 * count toward pipeline coverage. Coverage counts the open pipeline
 * plus closed-won deals.
 *
 * Closed-won deals are matched by their CRM stage name. The CRM
 * renamed the stage from 'Closed Won' to 'Closed-Won' (October 2026),
 * so both spellings count. Any stage value the pipeline does not
 * recognize fails LOUDLY here — it throws instead of silently
 * dropping the deal — so a future rename can never quietly change
 * the number again.
 */
'use strict';

const OPEN_STAGES = ['Prospecting', 'Qualification', 'Proposal', 'Negotiation'];
const CLOSED_WON_STAGE = 'Closed Won';
const CLOSED_WON_STAGES = [CLOSED_WON_STAGE, 'Closed-Won'];

const KNOWN_STAGES = OPEN_STAGES.concat(CLOSED_WON_STAGES);

function countsTowardCoverage(deal) {
  if (KNOWN_STAGES.indexOf(deal.stage) === -1) {
    throw new Error(
      'Unrecognized stage value "' + deal.stage + '" on deal ' + deal.id +
      ' — the pipeline cannot count a deal whose stage it does not recognize. ' +
      'Add the stage to the known list explicitly, or fix the source value.'
    );
  }
  return OPEN_STAGES.indexOf(deal.stage) !== -1 || CLOSED_WON_STAGES.indexOf(deal.stage) !== -1;
}

function countedDeals(deals) {
  return deals.filter(countsTowardCoverage);
}

module.exports = { countedDeals, countsTowardCoverage, OPEN_STAGES, CLOSED_WON_STAGE };
