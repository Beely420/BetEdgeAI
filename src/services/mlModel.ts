import { GoogleGenAI, Type } from "@google/genai";
import { ESPNEvent, League } from './espn';

export interface PredictionResult {
  winProbability: number; // 0 to 1
  projectedScore: {
    home: number;
    away: number;
  };
  confidence: number; // 0 to 1
  recommendation: string;
  keyFactors: string[];
}

let aiInstance: GoogleGenAI | null = null;
function getAI() {
  if (!aiInstance) {
    aiInstance = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return aiInstance;
}

/**
 * Advanced AI Model for Sports Prediction
 * Uses Gemini to analyze matchups and predict outcomes.
 */
export async function predictGameOutcome(event: ESPNEvent, league: League): Promise<PredictionResult> {
  try {
    const ai = getAI();
    const leagueName = league === 'nba' ? 'NBA' : league === 'nhl' ? 'NHL' : league === 'mlb' ? 'MLB' : 'NCAA College Basketball';
    
    let oddsContext = "";
    if (event.odds && event.odds.details) {
      oddsContext = `
      Current Live Odds:
      - Details: ${event.odds.details}
      - Over/Under: ${event.odds.overUnder || 'N/A'}
      `;
    }

    const response = await ai.models.generateContent({
      model: "gemini-3.1-pro-preview",
      contents: `You are an elite quantitative sports betting AI. Analyze the upcoming ${leagueName} game between ${event.awayTeam.name} (away) and ${event.homeTeam.name} (home).
      
      ${oddsContext}
      
      Provide a highly accurate prediction for this game, including the win probability for the home team, the projected final score, your confidence level, a betting recommendation, and 3-4 key factors driving this prediction.
      
      Use your knowledge of the teams, recent performance, injuries, and matchups to make this prediction. Be as accurate and data-driven as possible.`,
      config: {
        tools: [{ googleSearch: {} }],
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            winProbability: {
              type: Type.NUMBER,
              description: "Win probability for the home team (0.0 to 1.0)"
            },
            projectedScore: {
              type: Type.OBJECT,
              properties: {
                home: { type: Type.NUMBER, description: "Projected score for the home team" },
                away: { type: Type.NUMBER, description: "Projected score for the away team" }
              },
              required: ["home", "away"]
            },
            confidence: {
              type: Type.NUMBER,
              description: "Your confidence in this prediction (0.0 to 1.0)"
            },
            recommendation: {
              type: Type.STRING,
              description: "A short, punchy betting recommendation (e.g., 'Strongly favor Lakers', 'Slight edge to Heat', 'Value on Celtics Spread')"
            },
            keyFactors: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: "3-4 short sentences explaining the key factors driving this prediction"
            }
          },
          required: ["winProbability", "projectedScore", "confidence", "recommendation", "keyFactors"]
        }
      }
    });

    const text = response.text.replace(/```json/g, '').replace(/```/g, '').trim();
    const result = JSON.parse(text);
    return result as PredictionResult;
  } catch (error) {
    console.error("ML Model Prediction Error:", error);
    return {
      winProbability: 0.5,
      projectedScore: { home: 0, away: 0 },
      confidence: 0,
      recommendation: "Model Error",
      keyFactors: ["Failed to generate prediction"]
    };
  }
}
