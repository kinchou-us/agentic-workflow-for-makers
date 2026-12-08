/*
 * runMockServer.js — a thin local server standing in for the company's
 * internal systems (Decision Log P-002): Jira and Slack as data files,
 * served over real HTTP so the PM agent fetches them the way it would
 * fetch the real systems.
 *
 *   GET /jira/tickets            all request tickets
 *   GET /jira/tickets/:id        one ticket (404 JSON if unknown)
 *   GET /slack/messages          all thread messages
 *   GET /slack/messages?channel= only that channel's messages
 *
 * Every request is logged — to the console, and appended to a
 * calls.log beside the data it served (src/mocks/Jira/calls.log or
 * src/mocks/Slack/calls.log) — including the caller's X-Fetch-Reason
 * header, so the run record shows WHY each fetch happened. A request
 * with no header is logged as 'no reason given'; the design rule is
 * that the agent never fetches without a reason.
 *
 * Run:  node src/mocks/runMockServer.js     (port 4731)
 */
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = 4731;
const JIRA_DIR = path.join(__dirname, 'Jira');
const SLACK_DIR = path.join(__dirname, 'Slack');

const tickets = JSON.parse(fs.readFileSync(path.join(JIRA_DIR, 'tickets.json'), 'utf8'));
const messages = JSON.parse(fs.readFileSync(path.join(SLACK_DIR, 'messages.json'), 'utf8'));

function logCall(dir, req) {
  const reason = req.headers['x-fetch-reason'] || 'no reason given';
  const line = `${new Date().toISOString()} ${req.method} ${req.url} — reason: ${reason}`;
  console.log(line);
  fs.appendFileSync(path.join(dir, 'calls.log'), line + '\n');
}

function sendJson(res, status, body) {
  const text = JSON.stringify(body, null, 2);
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(text + '\n');
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);

  if (req.method === 'GET' && url.pathname === '/jira/tickets') {
    logCall(JIRA_DIR, req);
    return sendJson(res, 200, tickets);
  }
  const ticketMatch = url.pathname.match(/^\/jira\/tickets\/([^/]+)$/);
  if (req.method === 'GET' && ticketMatch) {
    logCall(JIRA_DIR, req);
    const ticket = tickets.find((t) => t.id === ticketMatch[1]);
    if (!ticket) return sendJson(res, 404, { error: `no such ticket: ${ticketMatch[1]}` });
    return sendJson(res, 200, ticket);
  }
  if (req.method === 'GET' && url.pathname === '/slack/messages') {
    logCall(SLACK_DIR, req);
    const channel = url.searchParams.get('channel');
    const out = channel ? messages.filter((m) => m.channel === channel) : messages;
    return sendJson(res, 200, out);
  }
  return sendJson(res, 404, { error: `no such route: ${req.method} ${url.pathname}` });
});

server.listen(PORT, () => {
  console.log(`mock internal systems listening on http://localhost:${PORT}`);
  console.log(`  jira:  ${tickets.length} tickets from src/mocks/Jira/tickets.json`);
  console.log(`  slack: ${messages.length} messages from src/mocks/Slack/messages.json`);
});
