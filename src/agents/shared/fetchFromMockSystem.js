/*
 * fetchFromMockSystem.js — the one place the agents talk HTTP to the
 * mock internal systems (src/mocks/runMockServer.js). Every fetch
 * carries an X-Fetch-Reason header: the mock server logs the reason
 * beside the data it served, so the run record shows WHY each fetch
 * happened. A fetch without a reason is refused here, before it is
 * ever sent — the design rule is that the agent never fetches
 * without a reason.
 *
 * Plain node, no dependencies.
 */
'use strict';

var http = require('node:http');

/* Makes a fetch reason safe to carry in an HTTP header value:
 * header values are limited to Latin-1, and plain printable ASCII
 * is the safe subset — typographic punctuation is mapped to its
 * ASCII kin, anything else to '?'. The full reason text stays in
 * the run log; the header (and so the server's call log) carries
 * this transport-safe form. */
function makeReasonHeaderSafe(reason) {
  return String(reason)
    .replace(/[—–]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .replace(/[^\x20-\x7E]/g, '?');
}

/* Performs a GET against the mock internal systems server and
 * resolves with the parsed JSON body.
 *   baseUrl    — e.g. 'http://localhost:4731'
 *   requestPath — e.g. '/jira/tickets' or '/slack/messages?channel=x'
 *   reason     — the plain-language reason for this fetch; recorded
 *                by the server in its calls.log. Required, non-empty.
 * Rejects on a missing reason, a non-200 status, or a network error. */
function fetchJsonFromMockSystem(baseUrl, requestPath, reason) {
  if (typeof reason !== 'string' || reason.trim().length === 0) {
    return Promise.reject(new Error('fetch refused: every fetch from a mock system must carry a reason'));
  }
  return new Promise(function (resolve, reject) {
    var url = new URL(requestPath, baseUrl);
    var request = http.get(url, { headers: { 'X-Fetch-Reason': makeReasonHeaderSafe(reason) } }, function (response) {
      var chunks = [];
      response.on('data', function (chunk) { chunks.push(chunk); });
      response.on('end', function () {
        var text = Buffer.concat(chunks).toString('utf8');
        if (response.statusCode !== 200) {
          reject(new Error('mock system answered HTTP ' + response.statusCode + ' for ' + requestPath + ': ' + text.slice(0, 200)));
          return;
        }
        try {
          resolve(JSON.parse(text));
        } catch (err) {
          reject(new Error('mock system returned non-JSON for ' + requestPath + ': ' + err.message));
        }
      });
    });
    request.on('error', reject);
  });
}

module.exports = {
  makeReasonHeaderSafe: makeReasonHeaderSafe,
  fetchJsonFromMockSystem: fetchJsonFromMockSystem
};
