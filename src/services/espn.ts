export interface ESPNTeam {
  id: string;
  name: string;
  homeAway: 'home' | 'away';
  logo?: string;
}

export interface ESPNStanding {
  team: {
    id: string;
    name: string;
    displayName: string;
    abbreviation: string;
    logo: string;
  };
  stats: {
    wins: number;
    losses: number;
    winPercent: string;
    gamesBehind: string;
    streak: string;
    l10: string;
    avgPointsFor?: number;
    avgPointsAgainst?: number;
    pointsFor?: number;
    pointsAgainst?: number;
    gamesPlayed?: number;
  };
}

export interface ESPNOdds {
  details: string;
  overUnder: number;
  provider?: string;
  moneyline?: {
    home: { open?: string; close?: string };
    away: { open?: string; close?: string };
  };
  spread?: {
    home: { openLine?: string; openOdds?: string; closeLine?: string; closeOdds?: string };
    away: { openLine?: string; openOdds?: string; closeLine?: string; closeOdds?: string };
  };
  total?: {
    over: { openLine?: string; openOdds?: string; closeLine?: string; closeOdds?: string };
    under: { openLine?: string; openOdds?: string; closeLine?: string; closeOdds?: string };
  };
}

export interface ESPNEvent {
  id: string;
  name: string;
  date: string;
  homeTeam: ESPNTeam;
  awayTeam: ESPNTeam;
  odds?: ESPNOdds;
}

export type League = 'nfl' | 'nba' | 'mens-college-basketball' | 'college-football' | 'nhl' | 'mlb' | 'wnba' | 'eng.1' | 'usa.1' | 'atp' | 'pga' | 'ufc';

const getSportForLeague = (league: League) => {
  if (league === 'nhl') return 'hockey';
  if (league === 'mlb') return 'baseball';
  if (league === 'nfl' || league === 'college-football') return 'football';
  if (league === 'eng.1' || league === 'usa.1') return 'soccer';
  if (league === 'atp') return 'tennis';
  if (league === 'pga') return 'golf';
  if (league === 'ufc') return 'mma';
  return 'basketball'; // nba, mens-college-basketball, wnba
};

const cache = new Map<string, { data: any, timestamp: number }>();
const inflight = new Map<string, Promise<any>>();

function getCached<T>(key: string, ttlMs: number): T | null {
  const cached = cache.get(key);
  if (cached && Date.now() - cached.timestamp < ttlMs) {
    return cached.data as T;
  }
  return null;
}

function setCache(key: string, data: any) {
  cache.set(key, { data, timestamp: Date.now() });
}

// Deduplicate concurrent identical requests; returns the in-flight promise
// if one exists, otherwise runs the loader and tracks it.
function dedupe<T>(key: string, loader: () => Promise<T>): Promise<T> {
  const existing = inflight.get(key);
  if (existing) return existing as Promise<T>;
  const promise = loader().finally(() => { inflight.delete(key); });
  inflight.set(key, promise);
  return promise;
}

export async function getESPNSchedule(league: League = 'nba', forceRefresh: boolean = false): Promise<ESPNEvent[]> {
  const cacheKey = `schedule_${league}`;
  if (!forceRefresh) {
    const cached = getCached<ESPNEvent[]>(cacheKey, 5 * 60 * 1000); // 5 minutes
    if (cached) return cached;
  }

  return dedupe(cacheKey, async () => {
   try {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const dateString = `${year}${month}${day}`;

    const sport = getSportForLeague(league);
    const groupParam = league === 'mens-college-basketball' ? '&groups=50' : '';
    let res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${sport}/${league}/scoreboard?dates=${dateString}${groupParam}&_=${Date.now()}`, { 
      cache: 'no-store'
    });
    let data = await res.json();
    
    let hasOdds = false;
    if (data.events) {
      hasOdds = data.events.some((event: any) => event.competitions?.[0]?.odds?.length > 0);
    }

    if (!hasOdds) {
      const tomorrow = new Date(now);
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tYear = tomorrow.getFullYear();
      const tMonth = String(tomorrow.getMonth() + 1).padStart(2, '0');
      const tDay = String(tomorrow.getDate()).padStart(2, '0');
      const tDateString = `${tYear}${tMonth}${tDay}`;
      
      res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${sport}/${league}/scoreboard?dates=${tDateString}${groupParam}&_=${Date.now()}`, { 
        cache: 'no-store'
      });
      data = await res.json();
    }
    
    if (!data.events) return [];

    const events = data.events.map((event: any) => {
      const comp = event.competitions?.[0];
      if (!comp) return null;
      
      const home = comp.competitors?.find((c: any) => c.homeAway === 'home') || comp.competitors?.[0] || {};
      const away = comp.competitors?.find((c: any) => c.homeAway === 'away') || comp.competitors?.[1] || {};
      
      let oddsData: ESPNOdds | undefined = undefined;
      if (comp.odds && comp.odds.length > 0 && comp.odds[0]) {
        const o = comp.odds[0];
        oddsData = {
          details: o.details || '',
          overUnder: o.overUnder,
          provider: o.provider?.name,
          moneyline: o.moneyline ? {
            home: { open: o.moneyline.home?.open?.odds, close: o.moneyline.home?.close?.odds },
            away: { open: o.moneyline.away?.open?.odds, close: o.moneyline.away?.close?.odds }
          } : undefined,
          spread: o.pointSpread ? {
            home: { openLine: o.pointSpread.home?.open?.line, openOdds: o.pointSpread.home?.open?.odds, closeLine: o.pointSpread.home?.close?.line, closeOdds: o.pointSpread.home?.close?.odds },
            away: { openLine: o.pointSpread.away?.open?.line, openOdds: o.pointSpread.away?.open?.odds, closeLine: o.pointSpread.away?.close?.line, closeOdds: o.pointSpread.away?.close?.odds }
          } : undefined,
          total: o.total ? {
            over: { openLine: o.total.over?.open?.line, openOdds: o.total.over?.open?.odds, closeLine: o.total.over?.close?.line, closeOdds: o.total.over?.close?.odds },
            under: { openLine: o.total.under?.open?.line, openOdds: o.total.under?.open?.odds, closeLine: o.total.under?.close?.line, closeOdds: o.total.under?.close?.odds }
          } : undefined
        };
      }

      const homeEntity = home?.team || home?.athlete || {};
      const awayEntity = away?.team || away?.athlete || {};

      return {
        id: event.id,
        name: event.name,
        date: event.date,
        homeTeam: { id: homeEntity.id || '0', name: homeEntity.displayName || 'TBD', homeAway: 'home', logo: homeEntity.logo || homeEntity.flag?.href },
        awayTeam: { id: awayEntity.id || '0', name: awayEntity.displayName || 'TBD', homeAway: 'away', logo: awayEntity.logo || awayEntity.flag?.href },
        odds: oddsData
      };
    }).filter(Boolean);
    
    setCache(cacheKey, events);
    return events;
   } catch (e) {
    console.error("Failed to fetch ESPN schedule", e);
    return [];
   }
  });
}

export async function getESPNRoster(teamId: string, league: League = 'nba', forceRefresh: boolean = false): Promise<string[]> {
  const cacheKey = `roster_${league}_${teamId}`;
  if (!forceRefresh) {
    const cached = getCached<string[]>(cacheKey, 60 * 60 * 1000); // 1 hour
    if (cached) return cached;
  }

  return dedupe(cacheKey, async () => {
    try {
      const sport = getSportForLeague(league);
      const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${sport}/${league}/teams/${teamId}/roster?_=${Date.now()}`, {
        cache: 'no-store'
      });
      const data = await res.json();

      if (!data.athletes) return [];

      const roster = data.athletes.map((a: any) => a.fullName || a.displayName || a.items?.[0]?.fullName).filter(Boolean);
      setCache(cacheKey, roster);
      return roster;
    } catch (e) {
      console.error(`Failed to fetch ESPN roster for team ${teamId}`, e);
      return [];
    }
  });
}

export async function getESPNNews(league: League = 'nba', forceRefresh: boolean = false): Promise<any[]> {
  const cacheKey = `news_${league}`;
  if (!forceRefresh) {
    const cached = getCached<any[]>(cacheKey, 10 * 60 * 1000); // 10 minutes
    if (cached) return cached;
  }

  return dedupe(cacheKey, async () => {
    try {
      const sport = getSportForLeague(league);
      const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${sport}/${league}/news?_=${Date.now()}`, {
        cache: 'no-store'
      });
      const data = await res.json();
      const articles = data.articles || [];
      setCache(cacheKey, articles);
      return articles;
    } catch (e) {
      console.error("Failed to fetch ESPN news", e);
      return [];
    }
  });
}

export async function getESPNStandings(league: League = 'nba', forceRefresh: boolean = false): Promise<{ name: string; standings: ESPNStanding[] }[]> {
  const cacheKey = `standings_${league}`;
  if (!forceRefresh) {
    const cached = getCached<{ name: string; standings: ESPNStanding[] }[]>(cacheKey, 10 * 60 * 1000); // 10 minutes
    if (cached) return cached;
  }

  return dedupe(cacheKey, async () => {
   try {
    const sport = getSportForLeague(league);
    const res = await fetch(`https://site.api.espn.com/apis/v2/sports/${sport}/${league}/standings?_=${Date.now()}`, { 
      cache: 'no-store'
    });
    const data = await res.json();
    
    if (!data.children) return [];

    const standingsData = data.children.map((conference: any) => {
      const standings = conference.standings.entries.map((entry: any) => {
        const getStat = (name: string) => entry.stats.find((s: any) => s.name === name || s.abbreviation === name)?.displayValue || '-';
        return {
          team: {
            id: entry.team.id,
            name: entry.team.name,
            displayName: entry.team.displayName,
            abbreviation: entry.team.abbreviation,
            logo: entry.team.logos?.[0]?.href || ''
          },
          stats: {
            wins: parseInt(getStat('wins'), 10) || 0,
            losses: parseInt(getStat('losses'), 10) || 0,
            winPercent: getStat('winPercent'),
            gamesBehind: getStat('gamesBehind'),
            streak: getStat('streak'),
            l10: getStat('L10'),
            avgPointsFor: parseFloat(getStat('avgPointsFor')) || undefined,
            avgPointsAgainst: parseFloat(getStat('avgPointsAgainst')) || undefined,
            pointsFor: parseFloat(getStat('pointsFor')) || undefined,
            pointsAgainst: parseFloat(getStat('pointsAgainst')) || undefined,
            gamesPlayed: parseInt(getStat('gamesPlayed'), 10) || undefined
          }
        };
      });
      return {
        name: conference.name,
        standings
      };
    });
    
    setCache(cacheKey, standingsData);
    return standingsData;
   } catch (e) {
    console.error("Failed to fetch ESPN standings", e);
    return [];
   }
  });
}

export async function getESPNTeamStats(teamId: string, league: League = 'nba'): Promise<any> {
  const cacheKey = `team_stats_${league}_${teamId}`;
  const cached = getCached<any>(cacheKey, 24 * 60 * 60 * 1000); // 24 hours
  if (cached) return cached;

  return dedupe(cacheKey, async () => {
    try {
      const sport = getSportForLeague(league);
      const res = await fetch(`https://site.api.espn.com/apis/site/v2/sports/${sport}/${league}/teams/${teamId}/statistics?_=${Date.now()}`, {
        cache: 'no-store'
      });
      const data = await res.json();
      setCache(cacheKey, data);
      return data;
    } catch (e) {
      console.error(`Failed to fetch ESPN team stats for ${teamId}`, e);
      return null;
    }
  });
}
