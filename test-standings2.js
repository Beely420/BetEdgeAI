async function test() {
  const res = await fetch('https://site.api.espn.com/apis/v2/sports/basketball/nba/standings');
  const data = await res.json();
  console.log(JSON.stringify(data.children[0].standings.entries[0], null, 2));
}
test();
