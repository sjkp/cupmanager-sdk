# CupManager API JavaScript SDK

A lightweight, zero-dependency JavaScript SDK for fetching, extracting, and resolving match scores, tournament details, divisions, stages, categories, and pitches from any tournament hosted on **CupManager**.

CupManager uses a custom, highly optimized graph-like API where results are returned in normalized reference structures (e.g., referencing entities via `href` keys). This SDK automatically traverses, parses, and resolves these reference chains, assembling flat, intuitive, and strongly typed JSON data structures for your application.

## Features

- **Zero Dependencies**: Uses native, modern JavaScript features and the standard `fetch` API.
- **Works Everywhere**: Fully compatible with Node.js (v18+), modern browsers, and edge runtimes.
- **Recursive Reference Resolution**: Seamlessly resolves normalized entities like `Match`, `MatchActor`, `Team`, `MatchResult`, `Division`, `Stage`, `Category`, and `Arena` into a unified layout.
- **Auto Pagination**: Handles fetching hundreds of matches effortlessly via the `getAllMatches` cursor-like paginator.
- **Multilingual Support**: Automatically resolves localized strings (such as stage and division names) to your preferred language (defaults to Swedish `sv` with automatic fallback to English `en`).

---

## Installation

Add this package to your project:

```bash
npm install cupmanager-api
```

*(Or simply copy `src/index.js` into your codebase, as it is completely self-contained!)*

---

## Quick Start

```javascript
import { CupManagerAPI } from 'cupmanager-api';

// Initialize the API with the subdomain of your tournament 
// (e.g., 'ystacupen' resolves to https://ystacupen.cupmanager.net)
const api = new CupManagerAPI({ subdomain: 'ystacupen' });

// Tournament ID can be found in the results website URL
const TOURNAMENT_ID = 76619222;

// Fetch all matches automatically traversing pages
const matches = await api.getAllMatches(TOURNAMENT_ID);

console.log(`Fetched ${matches.length} fully resolved matches!`);

// Print the first match result
const match = matches[0];
console.log(`
Match Number: ${match.matchNr}
Category: ${match.category.name} (${match.category.shortName})
Stage: ${match.stage.name} (Type: ${match.stage.type})
Division/Group: ${match.division ? match.division.name : 'N/A'}
Pitch/Arena: ${match.arena.name}
Kickoff: ${new Date(match.start).toLocaleString()}

Result:
${match.home.fullName}  ${match.result.homeGoals} - ${match.result.awayGoals}  ${match.away.fullName}
`);
```

---

## API Reference

### `new CupManagerAPI({ subdomain, baseUrl })`

Creates a new instance of the SDK client.

- **`subdomain`**: *string* (e.g. `'ystacupen'`). Builds URL to `https://${subdomain}.cupmanager.net`.
- **`baseUrl`**: *string* (e.g. `'https://ystacupen.cupmanager.net'`). Use this to specify custom domains or other endpoints.

---

### `api.getTournamentInfo(tournamentId, options)`

Retrieves metadata about the tournament, including all pitches/arenas and age categories with their stages.

#### Arguments:
- **`tournamentId`**: *number|string* — The CupManager tournament ID.
- **`options.lang`**: *string* (default: `'sv'`) — Language localization code.

#### Returns:
```json
{
  "id": 76619222,
  "name": "YstaCupen 2026",
  "publicResultsUrl": "https://ystacupen.cupmanager.net/2026,sv/result/",
  "teamCountPublished": true,
  "schedulePublished": true,
  "arenas": [
    {
      "id": 79392676,
      "name": "Sandskogens IP KG 1 9v9",
      "fieldName": "KG 1 9v9",
      "liveScreenUrl": "https://ystacupen.cupmanager.net/..."
    }
  ],
  "categories": [
    {
      "id": 76619634,
      "name": "Pojkar 13 Medel (födda 2013)",
      "shortName": "P13 M (f 2013)",
      "gender": "men",
      "age": 13,
      "stages": [
        {
          "id": 76619299,
          "name": "Gruppspel",
          "type": "conference"
        }
      ]
    }
  ]
}
```

---

### `api.getAllMatches(tournamentId, options)`

Auto-paginates and retrieves every single match in the tournament with full details.

#### Arguments:
- **`tournamentId`**: *number|string* — The CupManager tournament ID.
- **`options.limit`**: *number* (default: `50`) — Page size for each API fetch.
- **`options.lang`**: *string* (default: `'sv'`) — Language localization code.

#### Returns:
*Promise<Array<Match>>* (An array of [Match Object](#the-match-object-structure) structures).

---

### `api.getMatchesByWindow(tournamentId, options)`

Fetches a specific paginated page of matches.

#### Arguments:
- **`tournamentId`**: *number|string* — The CupManager tournament ID.
- **`options.limit`**: *number* (default: `35`) — Size of the page window.
- **`options.offset`**: *number* (default: `0`) — Number of items to skip.
- **`options.lang`**: *string* (default: `'sv'`) — Language localization code.

#### Returns:
*Promise<{ matches: Array<Match>, rawResponses: Object }>*

---

### `api.getMatchesByStatus(tournamentId, options)`

Retrieves matches grouped by status (`comingMatches`, `finishedMatches`, `liveMatches`).

#### Arguments:
- **`tournamentId`**: *number|string* — The CupManager tournament ID.
- **`options.lang`**: *string* (default: `'sv'`) — Language localization code.

#### Returns:
```json
{
  "comingMatches": [ ...Match Objects ],
  "finishedMatches": [ ...Match Objects ],
  "liveMatches": [ ...Match Objects ]
}
```

---

## The Match Object Structure

Every resolved match returned by the SDK follows this clean and detailed schema:

```json
{
  "id": 79405998,
  "matchNr": "15050800",
  "start": 1778828400000,
  "end": 1778831400000,
  "duration": 3000000,
  "finished": true,
  "live": false,
  "arena": {
    "id": 79392925,
    "name": "Sandskogens IP C 9v9",
    "fieldName": "C 9v9",
    "liveScreenUrl": "https://ystacupen.cupmanager.net/76619171,wrap=clean/result/matchWidget/79392925"
  },
  "division": {
    "id": 79405992,
    "name": "Grupp A"
  },
  "stage": {
    "id": 79405997,
    "name": "Gruppspel",
    "type": "conference"
  },
  "category": {
    "id": 76619636,
    "name": "Pojkar 13 Svår (födda 2013)",
    "shortName": "P13 S (f 2013)",
    "gender": "men",
    "age": 13
  },
  "home": {
    "actorId": 79405998,
    "name": "Alegria FK",
    "teamId": 77228367,
    "fullName": "Alegria FK P13 S (f 2013)",
    "clubName": "Alegria FK"
  },
  "away": {
    "actorId": 79405998,
    "name": "Bjärreds FF",
    "teamId": 79383839,
    "fullName": "Bjärreds FF P13 S (f 2013)",
    "clubName": "Bjärreds FF"
  },
  "result": {
    "finished": true,
    "homeGoals": 3,
    "awayGoals": 3,
    "homePoints": 1,
    "awayPoints": 1,
    "walkover": false,
    "penalties": false,
    "homeState": "tie",
    "awayState": "tie",
    "periodScores": [
      {
        "homeGoals": 3,
        "awayGoals": 3
      },
      {
        "homeGoals": 0,
        "awayGoals": 0
      }
    ]
  }
}
```

---

## Development & Testing

Tests are written using Node's native test runner (`node --test`), utilizing real response mock data parsed directly from the `cupmanager_har.har` payload.

Run tests:
```bash
npm test
```

## License

MIT
