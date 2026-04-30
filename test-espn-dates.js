import { getESPNSchedule } from './src/services/espn.js';

async function test() {
  console.log('Fetching without dates...');
  const schedule1 = await getESPNSchedule('nba');
  console.log('Without dates:', schedule1.length, schedule1.length > 0 ? schedule1[0].date : '');

  // Let's manually fetch with dates
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const dateString = `${year}${month}${day}`;
  
  console.log(`Fetching with dates=${dateString}...`);
  const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${dateString}`);
  const data = await res.json();
  console.log('With dates:', data.events?.length, data.events?.length > 0 ? data.events[0].date : '');
}

test();
