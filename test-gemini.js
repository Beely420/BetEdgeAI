global.window = { dispatchEvent: () => {} };
import { getBreakingNews, getTodaysGames } from './src/services/gemini.js';

async function test() {
  try {
    console.log('Testing getTodaysGames...');
    const games = await getTodaysGames('nba');
    console.log('Games:', games.length);

    console.log('Testing getBreakingNews...');
    const news = await getBreakingNews('nba', 'Injuries Only');
    console.log('News length:', news.length);
  } catch (e) {
    console.error('Error:', e);
  }
}

test();
