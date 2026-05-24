import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CupManagerAPI } from '../src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load the HAR file
const harPath = path.resolve(__dirname, '../har/cupmanager_har.har');
const harData = JSON.parse(fs.readFileSync(harPath, 'utf8'));
const entries = harData.log.entries;

// Helper to normalize call param for matching
function normalizeCall(callStr) {
  if (!callStr) return '';
  return decodeURIComponent(callStr).replace(/\s+/g, '');
}

// Mock the global fetch function
globalThis.fetch = async (url) => {
  const parsedUrl = new URL(url);
  const targetCall = parsedUrl.searchParams.get('call');
  const normalizedTarget = normalizeCall(targetCall);

  // Find matching entry in HAR file
  for (const entry of entries) {
    const entryUrl = new URL(entry.request.url);
    const entryCall = entryUrl.searchParams.get('call');
    
    if (normalizeCall(entryCall) === normalizedTarget) {
      const text = entry.response.content.text || '{}';
      return {
        ok: true,
        status: entry.response.status,
        statusText: entry.response.statusText,
        json: async () => JSON.parse(text)
      };
    }
  }

  console.log("Failed to match URL:", url);
  console.log("Normalized target call:", normalizedTarget);

  // Fallback to error if no match found
  return {
    ok: false,
    status: 404,
    statusText: `Not Found: Mock entry for query not found`
  };
};

test('CupManagerAPI - getTournamentInfo', async () => {
  const api = new CupManagerAPI({ subdomain: 'ystacupen' });
  const info = await api.getTournamentInfo(76619222);

  assert.equal(info.id, 76619222);
  assert.equal(info.name, 'YstaCupen 2026');
  assert.equal(info.schedulePublished, true);
  
  // Arenas checking
  assert.ok(info.arenas.length > 0);
  const firstArena = info.arenas.find(a => a.id === 79392676);
  assert.ok(firstArena);
  assert.equal(firstArena.name, 'Sandskogens IP KG 1 9v9');

  // Categories checking
  assert.ok(info.categories.length > 0);
  const firstCat = info.categories.find(c => c.id === 76619634);
  assert.ok(firstCat);
  assert.equal(firstCat.name, 'Pojkar 13 Medel (födda 2013)');
  assert.equal(firstCat.shortName, 'P13 M (f 2013)');
});

test('CupManagerAPI - getMatchesByWindow (Offset 0)', async () => {
  const api = new CupManagerAPI({ subdomain: 'ystacupen' });
  const { matches } = await api.getMatchesByWindow(76619222, { limit: 35, offset: 0 });

  assert.equal(matches.length, 35);

  const firstMatch = matches[0];
  assert.equal(firstMatch.id, 79405998);
  assert.equal(firstMatch.matchNr, '15050800');
  assert.equal(firstMatch.finished, true);

  // Teams & Actors
  assert.ok(firstMatch.home);
  assert.equal(firstMatch.home.fullName, 'Alegria FK P13 S (f 2013)');
  assert.equal(firstMatch.home.clubName, 'Alegria FK');

  assert.ok(firstMatch.away);
  assert.equal(firstMatch.away.fullName, 'Bjärreds FF P13 S (f 2013)');
  assert.equal(firstMatch.away.clubName, 'Bjärreds FF');

  // Results
  assert.ok(firstMatch.result);
  assert.equal(firstMatch.result.finished, true);
  assert.equal(firstMatch.result.homeGoals, 3);
  assert.equal(firstMatch.result.awayGoals, 3);
  assert.equal(firstMatch.result.homeState, 'tie');

  // Division & Stage & Category
  assert.ok(firstMatch.division);
  assert.equal(firstMatch.division.name, 'Grupp A');
  assert.ok(firstMatch.stage);
  assert.equal(firstMatch.stage.name, 'Gruppspel');
  assert.ok(firstMatch.category);
  assert.equal(firstMatch.category.name, 'Pojkar 13 Svår (födda 2013)');
});

test('CupManagerAPI - getMatchesByWindow (Offset 35)', async () => {
  const api = new CupManagerAPI({ subdomain: 'ystacupen' });
  const { matches } = await api.getMatchesByWindow(76619222, { limit: 35, offset: 35 });

  assert.equal(matches.length, 19);
});

test('CupManagerAPI - getAllMatches (Auto Pagination)', async () => {
  const api = new CupManagerAPI({ subdomain: 'ystacupen' });
  // Query with limit of 35 to test transition from page 1 to page 2
  const allMatches = await api.getAllMatches(76619222, { limit: 35 });

  // 35 matches on page 1 + 19 matches on page 2 = 54 total matches
  assert.equal(allMatches.length, 54);
});

test('CupManagerAPI - getMatchesByStatus', async () => {
  const api = new CupManagerAPI({ subdomain: 'ystacupen' });
  const statusGroup = await api.getMatchesByStatus(76619222);

  assert.ok(statusGroup.finishedMatches);
  assert.ok(statusGroup.comingMatches);
  assert.ok(statusGroup.liveMatches);
  
  // Checking that matches exist
  assert.ok(statusGroup.finishedMatches.length > 0);
  const sampleFinished = statusGroup.finishedMatches[0];
  assert.ok(sampleFinished.result);
  assert.equal(sampleFinished.result.finished, true);
});
