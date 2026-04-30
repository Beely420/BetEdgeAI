import https from 'https';

https.get('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard', (res) => {
  let data = '';
  res.on('data', (chunk) => { data += chunk; });
  res.on('end', () => {
    try {
      const json = JSON.parse(data);
      if (json.events?.length > 0) {
        const team = json.events[0].competitions[0].competitors[0].team;
        console.log('Team logo:', team.logo);
      }
    } catch (e) {
      console.error(e);
    }
  });
});
