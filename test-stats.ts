import https from 'https';

https.get('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/17/statistics', (res) => {
  let data = '';
  res.on('data', chunk => data += chunk);
  res.on('end', () => {
    const json = JSON.parse(data);
    console.log("Keys:", Object.keys(json));
    if (json.results) {
        console.log("Results keys:", Object.keys(json.results));
        if (json.results.stats) {
            console.log("Stats keys:", Object.keys(json.results.stats));
            if (json.results.stats.categories) {
                console.log("Categories[0] stats:", json.results.stats.categories[0].stats.slice(0, 3));
            }
        }
    }
  });
});
