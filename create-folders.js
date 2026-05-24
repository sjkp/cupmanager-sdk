import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { CupManagerAPI } from './src/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Helper to print CLI help
function printHelp() {
  console.log(`
CupManager Folder Creator CLI
============================
Fetches tournament matches from CupManager and generates structured folders for a specific team.

Usage:
  node create-folders.js [options]

Options:
  -s, --subdomain <subdomain>  CupManager subdomain (default: "ystacupen")
  -t, --tournament <id>        Tournament ID (default: 76619222)
  -q, --query <team>           Team name query to filter (default: "Kulladals FF blå")
  -f, --filter <type>          Filter match stage type: "all", "group", "playoff" (default: "all")
  -h, --help                   Display this help message

Example:
  node create-folders.js --query "Kulladals FF blå" --filter playoff
  node create-folders.js -s ystacupen -t 76619222 -q "Hammarby IF FF" -f group
`);
}

// Parse Command Line Arguments
const args = process.argv.slice(2);
let subdomain = 'ystacupen';
let tournamentId = 76619222;
let teamQuery = 'Kulladals FF blå';
let filterType = 'all'; // 'all', 'group', 'playoff'

for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === '-h' || arg === '--help') {
    printHelp();
    process.exit(0);
  } else if (arg === '-s' || arg === '--subdomain') {
    subdomain = args[++i];
  } else if (arg === '-t' || arg === '--tournament') {
    tournamentId = parseInt(args[++i], 10);
  } else if (arg === '-q' || arg === '--query' || arg === '--team') {
    teamQuery = args[++i];
  } else if (arg === '-f' || arg === '--filter') {
    filterType = args[++i].toLowerCase();
  }
}

if (!subdomain || !tournamentId || !teamQuery) {
  console.error('Error: Invalid parameters provided.');
  printHelp();
  process.exit(1);
}

// Clean Team Name for display/folder names
function cleanTeamName(fullName) {
  if (!fullName) return 'Unknown';
  return fullName
    .replace(/\s+P\d+\s+[MS]\s+\(f\s+\d+\)/gi, '')
    .replace(/\s+F\d+\s+[MS]\s+\(f\s+\d+\)/gi, '')
    .replace(/\s+\(f\s+\d+\)/gi, '')
    .trim();
}

// Dynamic Category Code builder
// Maps team color/level to code, e.g. "Kulladals FF ... blå" playing in F13/P13 -> P13_B
function getCategoryCode(catShortName, teamFullName = '') {
  if (!catShortName) return 'P13';
  
  // Extract base like P13 or F13
  const baseMatch = catShortName.match(/^([PF]\d+)/i);
  const base = baseMatch ? baseMatch[1].toUpperCase() : 'P13';
  
  // Check if team name or category name contains common color suffixes
  const lowerTeam = teamFullName.toLowerCase();
  let suffix = '';
  if (lowerTeam.includes('blå')) suffix = 'B';
  else if (lowerTeam.includes('svart')) suffix = 'S';
  else if (lowerTeam.includes('vit')) suffix = 'V';
  else if (lowerTeam.includes('gul')) suffix = 'G';
  else if (lowerTeam.includes('grön') || lowerTeam.includes('grom')) suffix = 'GR';
  else if (lowerTeam.includes('röd')) suffix = 'R';
  else {
    // Fallback to level (M for Medel, S for Svår)
    const levelMatch = catShortName.match(/^([PF]\d+)\s+([MS])/i);
    suffix = levelMatch ? levelMatch[2].toUpperCase() : 'M';
  }
  
  return `${base}_${suffix}`;
}

function formatDate(timestamp) {
  const d = new Date(timestamp);
  const options = { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit' };
  const formatter = new Intl.DateTimeFormat('sv-SE', options);
  return formatter.format(d);
}

function formatTime(timestamp) {
  const d = new Date(timestamp);
  const options = { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit', hour12: false };
  const formatter = new Intl.DateTimeFormat('sv-SE', options);
  return formatter.format(d);
}

async function main() {
  console.log(`\nInitializing CupManagerAPI for subdomain: "${subdomain}"...`);
  const api = new CupManagerAPI({ subdomain });

  console.log(`Fetching all matches for tournament: ${tournamentId}...`);
  try {
    const matches = await api.getAllMatches(tournamentId);
    console.log(`Successfully fetched ${matches.length} total matches.`);

    // 1. Filter by Team Query (supports partial matching, e.g., "Kulladals" & "blå")
    const queryParts = teamQuery.toLowerCase().split(/\s+/).filter(Boolean);
    const teamMatches = matches.filter(m => {
      const homeName = (m.home?.fullName || '').toLowerCase();
      const awayName = (m.away?.fullName || '').toLowerCase();
      
      const homeMatchesAll = queryParts.every(part => homeName.includes(part));
      const awayMatchesAll = queryParts.every(part => awayName.includes(part));
      
      return homeMatchesAll || awayMatchesAll;
    });

    console.log(`Found ${teamMatches.length} total matches matching team query: "${teamQuery}"`);

    // 2. Filter by Match Type (all / group / playoff)
    const filteredMatches = teamMatches.filter(m => {
      const isPlayoff = m.stage?.type === 'playoff';
      if (filterType === 'playoff') return isPlayoff;
      if (filterType === 'group') return !isPlayoff;
      return true;
    });

    console.log(`Filtered down to ${filteredMatches.length} matches (type filter: "${filterType}")\n`);

    if (filteredMatches.length === 0) {
      console.log('No matches matched the specified filters.');
      return;
    }

    // 3. Detect Folder Name Collisions to Append Stage Suffixes (e.g. -Group vs -Playoff)
    const folderBaseNames = new Map();
    const collisionIds = new Set();

    for (const match of filteredMatches) {
      const kickoffDate = formatDate(match.start);
      const cleanHome = cleanTeamName(match.home?.fullName);
      const cleanAway = cleanTeamName(match.away?.fullName);
      const isHomeQuery = queryParts.every(part => (match.home?.fullName || '').toLowerCase().includes(part));
      const queryTeamName = isHomeQuery ? match.home?.fullName : match.away?.fullName;
      const categoryCode = getCategoryCode(match.category?.shortName, queryTeamName);

      const baseName = `${kickoffDate}-${categoryCode}-${cleanHome} vs ${cleanAway}`;
      if (folderBaseNames.has(baseName)) {
        collisionIds.add(match.id);
        collisionIds.add(folderBaseNames.get(baseName).id);
      } else {
        folderBaseNames.set(baseName, match);
      }
    }

    // 4. Create folders and write markdown files
    for (const match of filteredMatches) {
      const kickoffDate = formatDate(match.start);
      const kickoffTime = formatTime(match.start);
      const cleanHome = cleanTeamName(match.home?.fullName);
      const cleanAway = cleanTeamName(match.away?.fullName);
      
      // Determine the category code (e.g., P13_B if team name contains blå)
      const isHomeQuery = queryParts.every(part => (match.home?.fullName || '').toLowerCase().includes(part));
      const queryTeamName = isHomeQuery ? match.home?.fullName : match.away?.fullName;
      const categoryCode = getCategoryCode(match.category?.shortName, queryTeamName);

      // Create structured folder name (appending suffix on collision)
      let folderName = `${kickoffDate}-${categoryCode}-${cleanHome} vs ${cleanAway}`;
      if (collisionIds.has(match.id)) {
        const stageSuffix = match.stage?.type === 'playoff' ? 'Playoff' : 'Group';
        folderName = `${folderName}-${stageSuffix}`;
      }
      
      const folderPath = path.resolve(__dirname, folderName);

      fs.mkdirSync(folderPath, { recursive: true });
      console.log(`Created folder: ${folderName}`);

      // Assemble Markdown Content
      let scoreSection = '';
      if (match.result) {
        let periodsText = '';
        if (match.result.periodScores && match.result.periodScores.length > 0) {
          periodsText = '\n### Period Scores\n' + match.result.periodScores.map((ps, idx) => {
            return `- **Period ${idx + 1}**: ${ps.homeGoals} - ${ps.awayGoals}`;
          }).join('\n');
        }

        scoreSection = `
## Match Score & Result
- **Status**: ${match.result.finished ? 'Finished' : 'Not finished'}
- **Final Score**: **${match.result.homeGoals} - ${match.result.awayGoals}**
- **Home State**: ${match.result.homeState || 'N/A'}
- **Away State**: ${match.result.awayState || 'N/A'}
- **Walkover (WO)**: ${match.result.walkover ? 'Yes' : 'No'}
- **Penalties**: ${match.result.penalties ? 'Yes' : 'No'}
${periodsText}
`;
      } else {
        scoreSection = `
## Match Score & Result
- **Status**: Scheduled / No Result Available
`;
      }

      const isPlayoff = match.stage?.type === 'playoff';
      const mdContent = `# ${isPlayoff ? 'Playoff ' : ''}Match Details: ${cleanHome} vs ${cleanAway}

## Overview
- **Match Number**: ${match.matchNr || 'N/A'}
- **Match ID**: ${match.id}
- **Kickoff Date**: ${kickoffDate}
- **Kickoff Time**: ${kickoffTime} (Europe/Stockholm)
- **Duration**: ${match.duration / 60000} minutes
- **Status**: ${match.finished ? 'Finished' : 'Scheduled'}
- **Live Match**: ${match.live ? 'Yes' : 'No'}

## Teams
### Home Team
- **Name**: ${match.home?.fullName || 'N/A'}
- **Short Name**: ${match.home?.name || 'N/A'}
- **Club**: ${match.home?.clubName || 'N/A'}
- **Team ID**: ${match.home?.teamId || 'N/A'}

### Away Team
- **Name**: ${match.away?.fullName || 'N/A'}
- **Short Name**: ${match.away?.name || 'N/A'}
- **Club**: ${match.away?.clubName || 'N/A'}
- **Team ID**: ${match.away?.teamId || 'N/A'}

${scoreSection}

## Tournament Context
- **Tournament**: YstaCupen 2026
- **Age Category**: ${match.category?.name || 'N/A'} (${match.category?.shortName || 'N/A'})
- **Stage**: ${match.stage?.name || 'N/A'} (${match.stage?.type || 'N/A'})
- **Group/Division**: ${match.division?.name || 'N/A'}

## Pitch & Arena Details
- **Arena/Location**: ${match.arena?.name || 'N/A'}
- **Field Name**: ${match.arena?.fieldName || 'N/A'}
- **Live Screen URL**: [Link](${match.arena?.liveScreenUrl || '#'})
`;

      const mdPath = path.join(folderPath, 'match_details.md');
      fs.writeFileSync(mdPath, mdContent, 'utf8');
      console.log(`  -> Wrote: ${path.basename(mdPath)}`);
    }

    console.log(`\nSuccessfully created directories and details for ${filteredMatches.length} matches!`);
  } catch (error) {
    console.error('An error occurred during execution:', error);
  }
}

main();
