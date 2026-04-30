import { getESPNSchedule } from './src/services/espn.js';

async function test() {
  const schedule = await getESPNSchedule('nba');
  if (schedule.length > 0) {
    console.log(JSON.stringify(schedule[0].odds, null, 2));
  }
}

test();
