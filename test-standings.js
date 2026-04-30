async function test() {
  const res = await fetch('https://site.api.espn.com/apis/v2/sports/basketball/nba/standings');
  const data = await res.json();
  console.log(JSON.stringify(data, null, 2).substring(0, 1000));
}
test();
