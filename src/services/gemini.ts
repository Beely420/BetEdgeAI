import { GoogleGenAI, Type } from "@google/genai";
import { getESPNSchedule, getESPNRoster, getESPNNews, ESPNOdds, League } from './espn';
import type { PredictionResult } from './mlModel';

export function logToTerminal(message: string) {
  const event = new CustomEvent('ai-log', { detail: message });
  window.dispatchEvent(event);
}

let aiInstance: GoogleGenAI | null = null;

function getAI() {
  if (!aiInstance) {
    aiInstance = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return aiInstance;
}

const cache = new Map<string, { data: string, timestamp: number }>();

function getCached(key: string, ttlMs: number): string | null {
  const cached = cache.get(key);
  if (cached && Date.now() - cached.timestamp < ttlMs) {
    return cached.data;
  }
  return null;
}

function setCache(key: string, data: string) {
  cache.set(key, { data, timestamp: Date.now() });
}

export interface NBAGame {
  homeTeam: string;
  awayTeam: string;
  time: string;
  moneylineHome?: string;
  moneylineAway?: string;
  spread?: string;
  overUnder?: string;
  homeTeamId?: string;
  awayTeamId?: string;
  homeTeamLogo?: string;
  awayTeamLogo?: string;
  detailedOdds?: ESPNOdds;
  league?: League;
  mlPrediction?: PredictionResult;
}

function getTargetDateContext() {
  const now = new Date();
  const today = now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const tomorrowDate = new Date(now);
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrow = tomorrowDate.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const currentTime = now.toLocaleTimeString('en-US');
  
  return `The current date and time is ${today} at ${currentTime}. If all or most games for today have already started or finished, focus on the games scheduled for tomorrow (${tomorrow}). Otherwise, focus on today's games.`;
}

export async function getTodaysGames(league: League = 'nba', forceRefresh: boolean = false): Promise<NBAGame[]> {
  logToTerminal(`Fetching today's ${league === 'nba' ? 'NBA' : league === 'nhl' ? 'NHL' : league === 'mlb' ? 'MLB' : 'NCAA'} schedule and odds from ESPN...`);

  try {
    const events = await getESPNSchedule(league, forceRefresh);
    const games: NBAGame[] = events.map(event => {
      // Parse time
      const date = new Date(event.date);
      const isTomorrow = date.getDate() !== new Date().getDate();
      const timeString = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
      const displayTime = isTomorrow ? `Tmrw ${timeString}` : timeString;
      
      return {
        homeTeam: event.homeTeam.name,
        awayTeam: event.awayTeam.name,
        homeTeamId: event.homeTeam.id,
        awayTeamId: event.awayTeam.id,
        homeTeamLogo: event.homeTeam.logo,
        awayTeamLogo: event.awayTeam.logo,
        time: displayTime,
        spread: event.odds?.details,
        overUnder: event.odds?.overUnder?.toString(),
        moneylineHome: event.odds?.moneyline?.home?.close,
        moneylineAway: event.odds?.moneyline?.away?.close,
        detailedOdds: event.odds,
        league
      };
    });
    
    logToTerminal(`Found ${games.length} games for today.`);
    return games;
  } catch (e) {
    console.error("Failed to fetch games", e);
    logToTerminal("Failed to fetch schedule data.");
    return [];
  }
}

export async function getGameDetails(homeTeam: string, awayTeam: string, homeTeamId?: string, awayTeamId?: string, detailedOdds?: ESPNOdds, league: League = 'nba'): Promise<string> {
  const cacheKey = `details_${homeTeam}_${awayTeam}_${league}`;
  const cached = getCached(cacheKey, 5 * 60 * 1000); // 5 minutes
  if (cached) return cached;

  const ai = getAI();
  const dateContext = getTargetDateContext();
  const leagueName = league === 'nba' ? 'NBA' : league === 'nhl' ? 'NHL' : league === 'mlb' ? 'MLB' : 'NCAA College Basketball';

  let playerStatsContext = "(Points, Rebounds, Assists)";
  if (league === 'mlb') playerStatsContext = "(Hits, Runs, RBIs, Strikeouts, ERA)";
  if (league === 'nhl') playerStatsContext = "(Goals, Assists, Points, Saves)";

  logToTerminal(`Fetching detailed game info for: ${awayTeam} @ ${homeTeam}...`);
  
  let rosterContext = "";
  if (homeTeamId && awayTeamId) {
    logToTerminal(`Fetching real-time rosters from ESPN...`);
    const homeRoster = await getESPNRoster(homeTeamId, league);
    const awayRoster = await getESPNRoster(awayTeamId, league);
    rosterContext = `
    CRITICAL ROSTER INSTRUCTION: Here are the VERIFIED CURRENT ROSTERS for the teams playing today. You MUST ONLY recommend player props for players who are explicitly listed on these rosters for their respective teams. DO NOT rely on your training data for player locations. If a player is not on the roster list below for a team, they DO NOT PLAY FOR THAT TEAM.
    
    ${homeTeam} Roster: ${homeRoster.join(', ')}
    ${awayTeam} Roster: ${awayRoster.join(', ')}
    `;
  }

  let oddsContext = "";
  if (detailedOdds) {
    oddsContext = `
    CRITICAL LIVE ODDS DATA:
    Here are the current live odds for this game from ${detailedOdds.provider || 'ESPN'}:
    - Spread: ${homeTeam} ${detailedOdds.spread?.home?.closeLine} / ${awayTeam} ${detailedOdds.spread?.away?.closeLine}
    - Moneyline: ${homeTeam} ${detailedOdds.moneyline?.home?.close} / ${awayTeam} ${detailedOdds.moneyline?.away?.close}
    - Total: Over ${detailedOdds.total?.over?.closeLine} / Under ${detailedOdds.total?.under?.closeLine}
    
    You MUST use these exact lines in your analysis. Do NOT invent or move lines. If you recommend an alternate line, state it clearly.
    `;
  }

  const response = await ai.models.generateContent({
    model: "gemini-3.1-pro-preview",
    contents: `You MUST use Google Search to find detailed, up-to-date game information for the upcoming ${leagueName} game between ${awayTeam} (away) and ${homeTeam} (home). ${dateContext}
    
    Current Timestamp: ${Date.now()} (Ensure you are providing the absolute latest information as of this exact moment).
    
    ${rosterContext}
    ${oddsContext}
    
    Please provide:
    1. **Odds Table**: A Markdown table showing the current real-time Moneyline, Spread, and Over/Under odds from **DraftKings**.
    2. **Team Rankings & Stats**: Current offensive and defensive ratings, pace, and overall standings for both teams.
    3. **Head-to-Head Records**: Recent matchups between these two teams and the outcomes.
    4. **Detailed Player Statistics**: Recent performance (last 5 games) and current season averages ${playerStatsContext} for the top 4-5 key players on each team. 
    5. **Player Images**: You MUST include a real, working image URL for each key player discussed. Embed it as a markdown image \`![Player Name](image_url)\`. Search for their ESPN headshot or official ${leagueName} headshot. Do not use placeholders.
    6. **Injury Report**: Current injuries for both teams.
    
    Format the response in clean Markdown. Use headings, bullet points, and bold text for readability.`,
    config: {
      tools: [{ googleSearch: {} }],
    }
  });

  logToTerminal("Game details fetched successfully.");
  const result = response.text || "Game details could not be generated.";
  setCache(cacheKey, result);
  return result;
}

export async function analyzeMatchup(homeTeam: string, awayTeam: string, homeTeamId?: string, awayTeamId?: string, detailedOdds?: ESPNOdds, league: League = 'nba'): Promise<string> {
  const cacheKey = `matchup_${homeTeam}_${awayTeam}_${league}`;
  const cached = getCached(cacheKey, 5 * 60 * 1000); // 5 minutes
  if (cached) return cached;

  const ai = getAI();
  const dateContext = getTargetDateContext();
  const leagueName = league === 'nba' ? 'NBA' : league === 'nhl' ? 'NHL' : league === 'mlb' ? 'MLB' : 'NCAA College Basketball';

  logToTerminal(`Analyzing matchup: ${awayTeam} @ ${homeTeam}...`);
  logToTerminal("Running predictive models and comparing odds...");

  let rosterContext = "";
  if (homeTeamId && awayTeamId) {
    const homeRoster = await getESPNRoster(homeTeamId, league);
    const awayRoster = await getESPNRoster(awayTeamId, league);
    rosterContext = `
    CRITICAL ROSTER INSTRUCTION: Here are the VERIFIED CURRENT ROSTERS for the teams playing today. You MUST ONLY recommend player props for players who are explicitly listed on these rosters for their respective teams. DO NOT rely on your training data for player locations. If a player is not on the roster list below for a team, they DO NOT PLAY FOR THAT TEAM.
    
    ${homeTeam} Roster: ${homeRoster.join(', ')}
    ${awayTeam} Roster: ${awayRoster.join(', ')}
    `;
  }

  let oddsContext = "";
  if (detailedOdds) {
    oddsContext = `
    CRITICAL LIVE ODDS DATA:
    Here are the current live odds for this game from ${detailedOdds.provider || 'ESPN'}:
    - Spread: ${homeTeam} ${detailedOdds.spread?.home?.closeLine} / ${awayTeam} ${detailedOdds.spread?.away?.closeLine}
    - Moneyline: ${homeTeam} ${detailedOdds.moneyline?.home?.close} / ${awayTeam} ${detailedOdds.moneyline?.away?.close}
    - Total: Over ${detailedOdds.total?.over?.closeLine} / Under ${detailedOdds.total?.under?.closeLine}
    
    You MUST use these exact lines in your analysis. Do NOT invent or move lines. If you recommend an alternate line, state it clearly.
    `;
  }

  let leagueMetrics = "";
  let playerPropsContext = "(e.g., points, rebounds, assists, threes)";
  let highRiskContext = "(e.g., First Basket Scorer, Player to record a Double-Double or Triple-Double, Alternate Spreads/Totals)";

  if (league === 'mlb') {
    leagueMetrics = `
    - **Metrics**: OPS, wOBA, ERA, FIP, WHIP, Strikeout Rate, Walk Rate.
    - **Matchup Dynamics**: Starting pitching matchups, bullpen ERA, handedness splits (LHP vs RHP), weather/park factors (e.g., wind at Wrigley).
    - **Game Outcomes**: Predict likely game outcomes including Win/Loss and Total Runs based on team performance, player stats, and historical data.`;
    playerPropsContext = "(e.g., hits, home runs, strikeouts, total bases)";
    highRiskContext = "(e.g., First Inning Runs, Player to hit a Home Run, Alternate Spreads/Totals)";
  } else if (league === 'nhl') {
    leagueMetrics = `
    - **Metrics**: Corsi For %, Expected Goals (xG), Save Percentage, High-Danger Chances.
    - **Matchup Dynamics**: Goalie matchups, power play vs penalty kill percentages, 5v5 play.`;
    playerPropsContext = "(e.g., goals, assists, shots on goal, saves)";
    highRiskContext = "(e.g., First Goalscorer, Player to record a Hat Trick, Alternate Spreads/Totals)";
  } else {
    leagueMetrics = `
    - **Metrics**: Offensive/Defensive Ratings, Net Rating, Pace, True Shooting %.
    - **Matchup Dynamics**: Rebounding differentials, 3-point shooting vs. perimeter defense, points in the paint vs. rim protection.`;
  }

  const response = await ai.models.generateContent({
    model: "gemini-3.1-pro-preview",
    contents: `You MUST use Google Search to perform a highly accurate, up-to-the-minute, data-driven sports betting analysis for the upcoming ${leagueName} game between ${awayTeam} (away) and ${homeTeam} (home). ${dateContext}
    
    Current Timestamp: ${Date.now()} (Ensure you are providing the absolute latest information as of this exact moment).
    
    ${rosterContext}
    ${oddsContext}
    
    CRITICAL INSTRUCTION: You MUST search for and check the latest ${leagueName} injury reports for the target date. Do NOT recommend any player props for players who are injured, out, or doubtful. You MUST explicitly search Google for "[Player Name] injury status" before recommending any player prop to verify they are actively playing today. If you cannot confirm a player is 100% active, DO NOT include them in any bets.

    CRITICAL INSTRUCTION: You MUST search for and verify the CURRENT ${leagueName} rosters for the 2025-2026 season. Do NOT rely on your training data for player locations. Verify a player's current team before recommending any player props.
    
    FORMATTING INSTRUCTION: Whenever you recommend a specific bet (Moneyline, Spread, Over/Under, or Player Prop), you MUST format it as a markdown link with the exact URL '#add-bet' and INCLUDE the odds in parentheses. 
    Example: [Lakers -5.5 (-110)](#add-bet) or [LeBron James Over 25.5 Points (-115)](#add-bet). This allows the user to click it and add it to their bet slip with the correct odds.
    
    To provide the best possible advice, you must act as an elite quantitative sports bettor and odds aggregator:
    - **Expected Value (+EV) Focus**: ONLY recommend bets where your calculated probability of winning is significantly higher than the implied probability of the sportsbook's odds. DO NOT force bets if there is no edge.
    - **Sharp Money & Line Movement**: Analyze how the lines have moved since opening. Follow the sharp money and fade the public when mathematically justified.
    - **Odds Tracking**: Use your search capabilities to find real-time lines ONLY on DraftKings. Do not use outdated odds.
    - **Advanced Modeling**: Incorporate nuanced statistical models. Simulate ensemble methods by weighting multiple factors (e.g., Monte Carlo game flow simulations, Poisson distributions for player props).
    ${leagueMetrics}
    - **Situational Factors**: Rest advantage (e.g., back-to-backs), travel schedule, home-court advantage metrics.
    - **Player Impact**: Usage rate shifts due to injuries, on/off court net rating differentials for key missing players.
    - **Betting Trends**: ATS (Against The Spread) records, Over/Under trends, and recent line movements.
    
    Show your mathematical reasoning and statistical comparisons briefly before giving the final picks.
    
    Please include:
    1. **DraftKings Odds**: Moneyline, Spread, Over/Under on DraftKings.
    2. **Quantitative Matchup Analysis**: Compare the advanced stats and situational factors mentioned above using your advanced models.
    3. **Injury Impact Assessment**: Who is out, and mathematically how does their absence affect the team's expected output?
    4. **Recent Betting Trends**: Analyze and display recent betting trends (ATS, O/U) for both teams.
    5. **Statistically Probable Bets**: Your top 1-2 HIGHEST CONFIDENCE recommended bets (e.g., Moneyline, Spread, Totals, Team Totals). If there is no clear mathematical edge in this game, EXPLICITLY STATE "PASS" and do not force a bet.
       - **CRITICAL**: For EVERY bet you recommend, you MUST include a calculated Win Probability %, the Implied Probability of the odds, the Expected Value (+EV) percentage, and a cute Risk Meter emoji (🟢 Low, 🟡 Medium, 🔴 High).
       - **CRITICAL**: Provide a detailed explanation that includes the statistical reasoning, relevant player/team stats, and how the current odds align with the prediction.
       - **CRITICAL**: Address potential discrepancies between your suggested lines and the live lines provided above. If your suggested line has significantly differed from current live lines, explain why (e.g., line movement due to injury news, sharp money).
    6. **Player Prop Recommendations**: Generate 1-3 highly selective player prop bet recommendations ${playerPropsContext} for key players based on statistical probability, recent performance, and matchup exploits. Ensure these players are confirmed to be playing. For every player mentioned in a prop bet, you MUST include a real, working image URL of that player embedded as a markdown image \`![Player Name](image_url)\`. Search for their ESPN or ${leagueName} headshot.
       - **CRITICAL**: For EVERY player prop you recommend, you MUST include a calculated Win Probability %, the Implied Probability of the odds, the Expected Value (+EV) percentage, and a cute Risk Meter emoji (🟢 Low, 🟡 Medium, 🔴 High). ONLY recommend props with a positive Expected Value (+EV).
       - **CRITICAL**: You MUST use Google Search to verify the EXACT CURRENT LINE for the player prop on DraftKings. DO NOT hallucinate, guess, or use outdated lines from your training data. If you cannot find the exact current line for a player prop, DO NOT RECOMMEND IT.
       - **CRITICAL**: Do NOT invent or move lines. If you are recommending an "Alternate Line" (e.g., standard line is 19.5 but you recommend 24.5 for better odds), you MUST explicitly state "Alternate Line" and mention what the standard line is.
       - **CRITICAL**: For EVERY player prop, you MUST explicitly state the player's injury status and the URL where you verified the odds. Example: "Verified active via ESPN. Odds verified via DraftKings."
    7. **High-Risk / Long Shot Bets**: Generate 1 specific high-risk, high-reward bet for this game ${highRiskContext}. 
       - **CRITICAL**: These must be actual high-risk bets with odds between +400 and +2000. Do NOT recommend safe bets (like -110 or +150) in this section.
       - **CRITICAL**: You MUST use Google Search to verify the EXACT current odds and lines for these specific high-risk markets on DraftKings. DO NOT hallucinate or guess the odds. NEVER write "(Odds estimated based on historical data)". If you cannot verify the exact odds for a specific high-risk prop on DraftKings, DO NOT RECOMMEND IT. Instead, recommend an Alternate Spread or Alternate Total that you CAN verify.
       - **CRITICAL**: You MUST verify the player is 100% ACTIVE and NOT INJURED before recommending a high-risk prop. If there is ANY doubt about their injury status, DO NOT include them.
       - **CRITICAL**: For EVERY bet you recommend, you MUST include a calculated Win Probability % and a cute Risk Meter emoji (🔴 High or 🌶️ Spicy).
    
    Format the response in clean Markdown. Use headings, bullet points, and bold text for readability.`,
    config: {
      tools: [{ googleSearch: {} }],
    }
  });

  logToTerminal("Matchup analysis complete.");
  const result = response.text || "Analysis could not be generated.";
  setCache(cacheKey, result);
  return result;
}

export async function generateParlay(league: League = 'nba', riskLevel: 'standard' | 'high-risk' = 'standard', forceRefresh: boolean = false): Promise<string> {
  const cacheKey = `parlay_${league}_${riskLevel}`;
  if (!forceRefresh) {
    const cached = getCached(cacheKey, 5 * 60 * 1000); // 5 minutes
    if (cached) return cached;
  }

  logToTerminal(`Fetching today's schedule from ESPN to find the best bets...`);
  const events = await getESPNSchedule(league, forceRefresh);
  
  if (events.length === 0) {
    return "No games scheduled for today.";
  }

  logToTerminal(`Running AI predictive models on all ${events.length} games to find the biggest edges...`);
  
  // Run the Gemini-powered ML model on all games in parallel
  const predictionPromises = events.map(async (event) => {
    // Import predictGameOutcome dynamically to avoid circular dependency if any
    const { predictGameOutcome } = await import('./mlModel');
    const prediction = await predictGameOutcome(event, league);
    return { event, prediction };
  });

  const predictions = await Promise.all(predictionPromises);

  // Sort by confidence to find the best spots
  predictions.sort((a, b) => b.prediction.confidence - a.prediction.confidence);

  // Take the top 3 games (or 4 if high risk, to give more options)
  const topGames = predictions.slice(0, riskLevel === 'high-risk' ? 4 : 3);

  logToTerminal(`Identified top ${topGames.length} games with the highest mathematical edge. Running deep analysis...`);

  let finalAnalysis = `# 🤖 AI Best Bets Finder\n\n`;
  finalAnalysis += `*I scanned the entire ${events.length}-game slate using our predictive models and identified the top ${topGames.length} games with the highest expected value (+EV). Here is the deep analysis for each:* \n\n---\n\n`;

  // Run analyzeMatchup for the top games
  for (const { event, prediction } of topGames) {
    logToTerminal(`Deep analyzing: ${event.awayTeam.name} @ ${event.homeTeam.name}...`);
    
    // We add a specific prompt prefix to guide analyzeMatchup to focus on the best bet
    const ai = getAI();
    const dateContext = getTargetDateContext();
    const leagueName = league === 'nba' ? 'NBA' : league === 'nhl' ? 'NHL' : league === 'mlb' ? 'MLB' : 'NCAA College Basketball';

    let rosterContext = "";
    if (event.homeTeam.id && event.awayTeam.id) {
      const homeRoster = await getESPNRoster(event.homeTeam.id, league);
      const awayRoster = await getESPNRoster(event.awayTeam.id, league);
      rosterContext = `
      CRITICAL ROSTER INSTRUCTION: Here are the VERIFIED CURRENT ROSTERS for the teams playing today. You MUST ONLY recommend player props for players who are explicitly listed on these rosters for their respective teams.
      ${event.homeTeam.name} Roster: ${homeRoster.join(', ')}
      ${event.awayTeam.name} Roster: ${awayRoster.join(', ')}
      `;
    }

    let oddsContext = "";
    if (event.odds) {
      oddsContext = `
      CRITICAL LIVE ODDS DATA:
      - Spread: ${event.homeTeam.name} ${event.odds.spread?.home?.closeLine} / ${event.awayTeam.name} ${event.odds.spread?.away?.closeLine}
      - Moneyline: ${event.homeTeam.name} ${event.odds.moneyline?.home?.close} / ${event.awayTeam.name} ${event.odds.moneyline?.away?.close}
      - Total: Over ${event.odds.total?.over?.closeLine} / Under ${event.odds.total?.under?.closeLine}
      `;
    }

    const riskPrompt = riskLevel === 'high-risk' 
      ? `Provide ONLY 1-2 HIGH-ODDS, RISKY, and UNIQUE bets for this game (e.g., First Basket, Alternate Spreads, Player Parlays). Odds must be between +400 and +2000.`
      : `Provide ONLY 1-2 of the absolute highest Expected Value (+EV) bets for this game (Spread, Total, or Player Prop).`;

    const response = await ai.models.generateContent({
      model: "gemini-3.1-pro-preview",
      contents: `You MUST use Google Search to perform a highly accurate, up-to-the-minute, data-driven sports betting analysis for the upcoming ${leagueName} game between ${event.awayTeam.name} and ${event.homeTeam.name}. ${dateContext}
      
      ${rosterContext}
      ${oddsContext}
      
      Our preliminary ML model gave this game a high confidence rating of ${(prediction.confidence * 100).toFixed(1)}% with the following recommendation: "${prediction.recommendation}".
      
      ${riskPrompt}
      
      CRITICAL INJURY INSTRUCTION: You MUST search Google for "[Player Name] injury status" before recommending any player prop to verify they are actively playing today.
      
      FORMATTING INSTRUCTION: Whenever you recommend a specific bet, you MUST format it as a markdown link with the exact URL '#add-bet' and INCLUDE the odds in parentheses. Example: [Lakers -5.5 (-110)](#add-bet).
      
      Please provide:
      1. **Top Bet(s)**: The best 1-2 bets for this specific game. Include the DraftKings odds.
      2. **Quantitative Reasoning**: Why is this a strong play? Include the +EV calculation and win probability.
      3. **Player Images**: If recommending a player prop, include a real image URL of the player embedded as \`![Player Name](image_url)\`.
      
      Format in clean Markdown. Keep it concise and focused on the bets.`,
      config: {
        tools: [{ googleSearch: {} }],
      }
    });

    finalAnalysis += `## ${event.awayTeam.name} @ ${event.homeTeam.name}\n`;
    finalAnalysis += `**Model Confidence:** ${(prediction.confidence * 100).toFixed(1)}% | **Projected Score:** ${prediction.projectedScore.away} - ${prediction.projectedScore.home}\n\n`;
    finalAnalysis += response.text + `\n\n---\n\n`;
  }

  logToTerminal("Best bets finder complete.");
  setCache(cacheKey, finalAnalysis);
  return finalAnalysis;
}

export async function getBreakingNews(league: League = 'nba', category: string = 'News & Injuries', forceRefresh: boolean = false): Promise<string> {
  const cacheKey = `news_${league}_${category}`;
  if (!forceRefresh) {
    const cached = getCached(cacheKey, 10 * 60 * 1000); // 10 minutes
    if (cached) return cached;
  }

  const ai = getAI();
  const dateContext = getTargetDateContext();
  const leagueName = league === 'nba' ? 'NBA' : league === 'nhl' ? 'NHL' : league === 'mlb' ? 'MLB' : 'NCAA College Basketball';

  logToTerminal(`Fetching ${category.toLowerCase()} updates from ESPN...`);
  
  const articles = await getESPNNews(league, forceRefresh);
  const newsContext = articles.slice(0, 10).map((a: any) => `- ${a.headline}: ${a.description}`).join('\n');

  const response = await ai.models.generateContent({
    model: "gemini-3.1-pro-preview",
    contents: `You MUST use Google Search to find the most recent, real-time ${category.toLowerCase()} updates for ${leagueName}. ${dateContext} 
    
    Current Timestamp: ${Date.now()} (Ensure you are providing the absolute latest information as of this exact moment).
    
    CRITICAL: Here are the latest headlines directly from ESPN. Use these as your primary source of truth, and search Google for any additional context if needed:
    ${newsContext}
    
    Focus specifically on ${category}. If the category is "Injuries", focus heavily on star player injuries, questionable statuses, and how it impacts the betting lines. If it's "Lineup Changes", focus on starting rotations and minute restrictions. If it's "Rumors", focus on trades or coaching changes.
    
    Format the response in clean Markdown using headings, bullet points, and bold text. Group the information logically based on the requested category.`,
    config: {
      tools: [{ googleSearch: {} }],
    }
  });

  logToTerminal(`${category} fetched successfully.`);
  const result = response.text || `${category} could not be fetched.`;
  setCache(cacheKey, result);
  return result;
}

export async function askAILogic(query: string, league: League): Promise<string> {
  const ai = getAI();
  const dateContext = getTargetDateContext();
  const leagueName = league === 'nba' ? 'NBA' : league === 'nhl' ? 'NHL' : league === 'mlb' ? 'MLB' : 'NCAA College Basketball';

  logToTerminal(`Asking AI about ${leagueName}...`);
  
  let scheduleContext = "";
  try {
    const events = await getESPNSchedule(league, false);
    if (events && events.length > 0) {
      scheduleContext = `\nTODAY'S SCHEDULE:\n${events.map(e => `- ${e.awayTeam.name} @ ${e.homeTeam.name}`).join('\n')}\n`;
    }
  } catch (e) {
    console.error("Failed to fetch schedule for Ask AI context", e);
  }

  const response = await ai.models.generateContent({
    model: "gemini-3.1-pro-preview",
    contents: `You MUST use Google Search to act as an elite quantitative sports betting analyst and historian. The user is asking a question about American sports.
    
    Current Timestamp: ${Date.now()} (${dateContext})
    ${scheduleContext}
    
    User Query: "${query}"
    
    Current League Context: ${leagueName} (But feel free to answer about any American sport if the query specifies it, like NFL, MLB, NHL, NBA, NCAA).
    
    CRITICAL INSTRUCTION: You MUST provide the most statistical outcomes while taking into account everything that influences the outcome of the question. 
    You MUST consider and explicitly mention:
    - **News & Injuries**: Recent news, suspensions, or injuries that affect the outcome.
    - **Historical Trends**: How have these teams/players performed in this exact situation historically?
    - **Matchup Dynamics**: Specific player vs player or scheme vs scheme advantages.
    - **Location & Environment**: Home court/field advantage, weather (if outdoor sport), travel fatigue, altitude.
    - **Advanced Metrics**: Use advanced stats (DVOA, EPA, Net Rating, wRC+, etc.) to back up your claims.

    CRITICAL ODDS AND PARLAY INSTRUCTIONS (IF THE USER ASKS FOR BETS OR PARLAYS):
    1. **Expected Value (+EV) Focus**: ONLY recommend bets where your calculated probability of winning is significantly higher than the implied probability of the sportsbook's odds.
    2. **Exact Odds Verification**: You MUST use Google Search to verify the EXACT current odds and lines on DraftKings or FanDuel for TODAY'S game. DO NOT hallucinate, guess, or estimate odds. DO NOT use historical averages as the betting line. If you cannot verify the exact current line for a player prop, DO NOT recommend it. YOU WILL BE PENALIZED IF YOU INVENT A LINE.
    3. **No Invented Lines**: DO NOT INVENT ALTERNATE LINES. If the standard line on DraftKings is 2.5, you MUST use 2.5. Do not suggest 3.5 unless you explicitly state it is an 'Alternate Line' and you have verified the odds for that specific alternate line.
    4. **User Constraints**: If the user asks for a specific odds target (e.g., "+3000 odds"), you MUST construct a bet or parlay that mathematically reaches those odds using real, verified lines. Do NOT provide a +1800 parlay if they asked for +3000. Keep adding or modifying legs until the mathematical parlay odds hit the user's exact target.
    5. **Parlay Math**: If you build a parlay, the final odds must be mathematically correct based on the individual leg odds.
    6. **Injury Verification**: You MUST search Google for "[Player Name] injury status" before recommending any player prop. DO NOT recommend props for injured or doubtful players.
    7. **Formatting**: Whenever you recommend a specific bet (Moneyline, Spread, Over/Under, or Player Prop), you MUST format it as a markdown link with the exact URL '#add-bet' and INCLUDE the odds in parentheses. Example: [Lakers -5.5 (-110)](#add-bet) or [LeBron James Over 25.5 Points (-115)](#add-bet).
    
    Format your response in clean Markdown. Use headings, bullet points, and bold text to make the data easy to read. Be objective and data-driven.`,
    config: {
      tools: [{ googleSearch: {} }],
    }
  });

  logToTerminal("AI response generated.");
  return response.text || "Could not generate an answer.";
}

export async function analyzeBetSlip(bets: string[], bankroll: number): Promise<string> {
  const cacheKey = `betslip_${bets.join('|')}_${bankroll}`;
  const cached = getCached(cacheKey, 5 * 60 * 1000); // 5 minutes
  if (cached) return cached;

  const ai = getAI();
  const dateContext = getTargetDateContext();

  logToTerminal("Analyzing bet slip correlation and calculating Kelly Criterion stakes...");

  const response = await ai.models.generateContent({
    model: "gemini-3.1-pro-preview",
    contents: `Act as an elite quantitative sports betting analyst. I have a total betting bankroll of $${bankroll}. I have selected the following bets for ${dateContext}:
    
    Current Timestamp: ${Date.now()} (Ensure you are providing the absolute latest information as of this exact moment).
    
    ${bets.map((bet, i) => `${i + 1}. ${bet}`).join('\n')}
    
    Please analyze these specific bets and advise me on the optimal betting strategy. 
    Specifically, determine if these bets should be combined into a parlay, played as single straight bets, or placed as round robin picks. 
    Base your decision on correlation (e.g., "if this bet hits, then this bet should also hit" - positive correlation makes for a good Same Game Parlay, while negative correlation is bad for parlays).
    
    Provide:
    1. **Correlation Analysis**: How do these bets relate to each other? Are they positively correlated, negatively correlated, or independent?
    2. **Optimal Strategy**: Should I parlay them (and which ones together), play them as singles, or use a round robin strategy? Why?
    3. **Risk/Reward Assessment**: What is the risk profile of your recommended strategy?
    4. **Bankroll Management & Staking**: Based on my $${bankroll} bankroll, the Kelly Criterion (or fractional Kelly), and the confidence level of these bets, suggest EXACT stake amounts (in dollars and units) for EACH recommended bet, parlay, or round robin. Explain the math behind your staking recommendation.
    
    Format the response in clean Markdown.`,
    config: {
      tools: [{ googleSearch: {} }],
    }
  });

  logToTerminal("Bet slip analysis complete.");
  const result = response.text || "Bet slip analysis could not be generated.";
  setCache(cacheKey, result);
  return result;
}
