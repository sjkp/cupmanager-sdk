import { CupManagerAPI } from './src/index.js';

// Initialize the API with the subdomain of the tournament
// For example, "goteborgcupfotboll" which translates to https://goteborgcupfotboll.cupmanager.net
const api = new CupManagerAPI({ subdomain: 'goteborgcupfotboll' });

const TOURNAMENT_ID = 69886549;

async function run() {
  console.log('=== Fetching Tournament Info ===');
  try {
    const info = await api.getTournamentInfo(TOURNAMENT_ID);
    console.log(`Tournament Name: ${info.name}`);
    console.log(`Results URL: ${info.publicResultsUrl}`);
    console.log(`Total Arenas/Pitches: ${info.arenas.length}`);
    console.log(`Total Age Categories: ${info.categories.length}`);
    
    console.log('\nCategories details:');
    info.categories.forEach(cat => {
      console.log(`- ${cat.name} (${cat.shortName}) - Gender: ${cat.gender}, Age: ${cat.age}`);
      cat.stages.forEach(stage => {
        console.log(`  * Stage: ${stage.name} (${stage.type})`);
      });
    });

    console.log('\n=== Fetching All Matches (Auto Pagination) ===');
    const matches = await api.getAllMatches(TOURNAMENT_ID, { limit: 35 });
    console.log(`Successfully retrieved and resolved ${matches.length} matches!`);

    // Group matches by category
    const matchesByCategory = {};
    matches.forEach(match => {
      const catName = match.category?.name || 'Unknown Category';
      if (!matchesByCategory[catName]) {
        matchesByCategory[catName] = [];
      }
      matchesByCategory[catName].push(match);
    });

    console.log('\n=== Displaying Some Sample Match Scores ===');
    for (const [categoryName, matchGroup] of Object.entries(matchesByCategory)) {
      console.log(`\nCategory: ${categoryName} (${matchGroup.length} matches)`);
      
      // Print first 3 matches in this category
      matchGroup.slice(0, 3).forEach(match => {
        const homeName = match.home?.fullName || 'TBD';
        const awayName = match.away?.fullName || 'TBD';
        const date = new Date(match.start).toLocaleString('sv-SE', {
          dateStyle: 'short',
          timeStyle: 'short'
        });
        
        let scoreStr = 'vs';
        if (match.result && match.result.finished) {
          scoreStr = `${match.result.homeGoals} - ${match.result.awayGoals}`;
          if (match.result.walkover) scoreStr += ' (WO)';
        }

        console.log(`  [${date}] ${homeName}  ${scoreStr}  ${awayName}`);
        if (match.arena) {
          console.log(`    Pitch: ${match.arena.name}`);
        }
        if (match.division) {
          console.log(`    Group: ${match.division.name} | Stage: ${match.stage?.name}`);
        }
      });
    }

  } catch (err) {
    console.error('Error running CupManager API SDK demo:', err);
  }
}

// NOTE: Since example.js requires real network access, this mock script running inside a 
// VM without actual internet access can be executed against our mocked fetch (or run on the web if allowed).
// In a real environment, it will fetch directly from CupManager's live server.
run();
