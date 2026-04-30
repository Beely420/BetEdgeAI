import https from 'https';

https.get('https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/scoreboard', (res) => {
  let data = '';
  res.on('data', (chunk) => { data += chunk; });
  res.on('end', () => {
    try {
      const json = JSON.parse(data);
      console.log('Events:', json.events?.length);
      if (json.events?.length > 0) {
        console.log('First event:', json.events[0].name);
      }
    } catch (e) {
      console.error(e);
    }
  });
}).on('error', (err) => {
  console.error('Error:', err.message);
});
