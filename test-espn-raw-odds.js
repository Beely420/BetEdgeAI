import { getESPNSchedule } from './src/services/espn.js';

async function test() {
  const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=20260227`);
  const data = await res.json();
  if (data.events) {
    for (const event of data.events) {
      if (event.competitions[0].odds) {
        console.log(JSON.stringify(event.competitions[0].odds[0], null, 2));
        break;
      }
    }
  }
}

test();
