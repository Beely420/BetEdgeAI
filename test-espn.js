import { getESPNSchedule, getESPNNews } from './src/services/espn.js';

async function test() {
  console.log('Testing schedule...');
  const schedule = await getESPNSchedule('nba');
  console.log('Schedule:', schedule.length);

  console.log('Testing news...');
  const news = await getESPNNews('nba');
  console.log('News:', news.length);
}

test();
