import React, { useState, useEffect, useRef } from 'react';
import { Activity, Calendar, ChevronRight, Search, TrendingUp, AlertCircle, Loader2, Zap, Newspaper, RefreshCw, Receipt, Plus, Trash2, DollarSign, Terminal as TerminalIcon, X, Menu, List, CheckCircle2, Flame, MessageSquare, Trophy, Moon, Sun } from 'lucide-react';
import { getTodaysGames, analyzeMatchup, generateParlay, getBreakingNews, analyzeBetSlip, NBAGame, getGameDetails, askAILogic } from './services/gemini';
import { ESPNOdds, League, getESPNStandings, ESPNStanding, getESPNRoster } from './services/espn';
import { predictGameOutcome, PredictionResult } from './services/mlModel';
import Markdown from 'react-markdown';
import { cn } from './lib/utils';
import { motion, AnimatePresence } from 'motion/react';

function CustomMarkdown({ children, components = {}, ...props }: any) {
  const mergedComponents = React.useMemo(() => ({
    img: ({ node, ...imgProps }: any) => (
      <img 
        {...imgProps} 
        className="w-1/2 h-auto rounded-lg my-4 border border-surface-4" 
        referrerPolicy="no-referrer" 
      />
    ),
    ...components
  }), [components]);

  return (
    <Markdown
      {...props}
      components={mergedComponents}
    >
      {children}
    </Markdown>
  );
}

const MarkdownWithBets = React.memo(function MarkdownWithBets({ content, onAddBet }: { content: string, onAddBet: (bet: string) => void }) {
  // Pre-process content to wrap stats in markdown links for styling
  const processedContent = React.useMemo(() => {
    if (!content) return '';
    return content
      .replace(/\b(\d+(?:\.\d+)?\s+)?(Points|PTS)\b(?![^\[]*\])/gi, '[$&](#stat-points)')
      .replace(/\b(\d+(?:\.\d+)?\s+)?(Assists|AST)\b(?![^\[]*\])/gi, '[$&](#stat-assists)')
      .replace(/\b(\d+(?:\.\d+)?\s+)?(Rebounds|REB)\b(?![^\[]*\])/gi, '[$&](#stat-rebounds)')
      .replace(/\b(\d+(?:\.\d+)?\s+)?(Steals|STL)\b(?![^\[]*\])/gi, '[$&](#stat-steals)')
      .replace(/\b(\d+(?:\.\d+)?\s+)?(Blocks|BLK)\b(?![^\[]*\])/gi, '[$&](#stat-blocks)')
      .replace(/\b(\d+(?:\.\d+)?\s+)?(Turnovers|TOV)\b(?![^\[]*\])/gi, '[$&](#stat-turnovers)')
      .replace(/\b(\d+(?:\.\d+)?\s+)?(Threes|3PM|3PT|3-pointers|3 pointers)\b(?![^\[]*\])/gi, '[$&](#stat-threes)');
  }, [content]);

  const components = React.useMemo(() => ({
    a: ({ node, href, children, ...props }: any) => {
      if (href === '#add-bet') {
        return (
          <button 
            onClick={(e) => {
              e.preventDefault();
              
              // Helper to extract text from React children
              const extractText = (child: any): string => {
                if (typeof child === 'string') return child;
                if (typeof child === 'number') return String(child);
                if (Array.isArray(child)) return child.map(extractText).join('');
                if (child && child.props && child.props.children) {
                  return extractText(child.props.children);
                }
                return '';
              };
              
              const betText = extractText(children);
              onAddBet(betText);
            }}
            className="inline-flex items-center gap-1 bg-[var(--color-accent)]/10 text-[var(--color-accent)] px-2 py-0.5 rounded text-sm font-bold hover:bg-[var(--color-accent)]/20 border border-[var(--color-accent)]/30 transition-colors mx-1 my-1"
          >
            <Plus className="w-3 h-3" />
            {children}
          </button>
        );
      }
      
      if (href === '#stat-points') {
        return <span className="text-green-500 font-bold">{children}</span>;
      }
      if (href === '#stat-assists') {
        return <span className="text-yellow-500 font-bold">{children}</span>;
      }
      if (href === '#stat-rebounds') {
        return <span className="text-blue-500 font-bold">{children}</span>;
      }
      if (href === '#stat-steals') {
        return <span className="text-purple-500 font-bold">{children}</span>;
      }
      if (href === '#stat-blocks') {
        return <span className="text-red-500 font-bold">{children}</span>;
      }
      if (href === '#stat-turnovers') {
        return <span className="text-orange-500 font-bold">{children}</span>;
      }
      if (href === '#stat-threes') {
        return <span className="text-cyan-500 font-bold">{children}</span>;
      }
      
      return <a href={href} {...props}>{children}</a>;
    }
  }), [onAddBet]);

  return (
    <CustomMarkdown components={components}>
      {processedContent}
    </CustomMarkdown>
  );
});

type LogEntry = { time: string; message: string };

function Terminal({ isOpen, onClose }: { isOpen: boolean, onClose: () => void }) {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [position, setPosition] = useState({ x: 20, y: 20 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const handleLog = (e: CustomEvent<string>) => {
      setLogs(prev => [...prev, { time: new Date().toLocaleTimeString(), message: e.detail }]);
    };
    window.addEventListener('ai-log', handleLog as EventListener);
    return () => window.removeEventListener('ai-log', handleLog as EventListener);
  }, []);

  const handleMouseDown = (e: React.MouseEvent) => {
    setIsDragging(true);
    setDragStart({ x: e.clientX - position.x, y: e.clientY - position.y });
  };

  const handleMouseMove = (e: MouseEvent) => {
    if (isDragging) {
      setPosition({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  useEffect(() => {
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleMouseUp);
    } else {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging, dragStart]);

  const bottomRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isOpen) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, isOpen]);

  if (!isOpen) return null;

  return (
    <div 
      style={{ left: position.x, top: position.y }}
      className="fixed z-50 w-96 bg-black border border-surface-7 rounded-lg shadow-2xl overflow-hidden flex flex-col font-mono text-xs"
    >
      <div 
        onMouseDown={handleMouseDown}
        className="bg-surface-2 border-b border-surface-7 p-2 flex justify-between items-center cursor-move select-none"
      >
        <div className="flex items-center gap-2 text-[var(--color-accent)]">
          <TerminalIcon className="w-4 h-4" />
          <span>AI_Terminal</span>
        </div>
        <button onClick={onClose} className="text-tertiary hover:text-primary">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-4 h-64 overflow-y-auto bg-black text-[var(--color-accent)] space-y-2">
        {logs.map((log, i) => (
          <div key={i} className="flex gap-2">
            <span className="text-quaternary">[{log.time}]</span>
            <span className="break-words flex-1">{log.message}</span>
          </div>
        ))}
        {logs.length === 0 && <div className="text-quaternary italic">Waiting for AI tasks...</div>}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState<'today' | 'custom' | 'parlay' | 'news' | 'standings' | 'bet-slip' | 'ask-ai' | 'march-madness'>('today');
  const [league, setLeague] = useState<League>('nba');
  const [bets, setBets] = useState<string[]>(() => {
    const saved = localStorage.getItem('betEdge_bets');
    return saved ? JSON.parse(saved) : [];
  });
  const [isTerminalOpen, setIsTerminalOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('betEdge_theme');
    return (saved as 'dark' | 'light') || 'dark';
  });

  useEffect(() => {
    localStorage.setItem('betEdge_theme', theme);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('betEdge_bets', JSON.stringify(bets));
  }, [bets]);

  useEffect(() => {
    if (league === 'nhl') {
      document.documentElement.style.setProperty('--color-accent', '#00FFFF');
      document.documentElement.style.setProperty('--color-accent-dark', '#00CCCC');
    } else if (league === 'mlb') {
      document.documentElement.style.setProperty('--color-accent', '#3b82f6'); // Blue
      document.documentElement.style.setProperty('--color-accent-dark', '#2563eb');
    } else if (league === 'mens-college-basketball') {
      document.documentElement.style.setProperty('--color-accent', '#f97316'); // Orange
      document.documentElement.style.setProperty('--color-accent-dark', '#ea580c');
    } else if (league === 'nfl') {
      document.documentElement.style.setProperty('--color-accent', '#ff5722'); // Deep Orange
      document.documentElement.style.setProperty('--color-accent-dark', '#e64a19');
    } else if (league === 'college-football') {
      document.documentElement.style.setProperty('--color-accent', '#ef4444'); // Red
      document.documentElement.style.setProperty('--color-accent-dark', '#dc2626');
    } else if (league === 'wnba') {
      document.documentElement.style.setProperty('--color-accent', '#f43f5e'); // Rose
      document.documentElement.style.setProperty('--color-accent-dark', '#e11d48');
    } else if (league === 'eng.1') {
      document.documentElement.style.setProperty('--color-accent', '#8b5cf6'); // Purple
      document.documentElement.style.setProperty('--color-accent-dark', '#7c3aed');
    } else if (league === 'usa.1') {
      document.documentElement.style.setProperty('--color-accent', '#10b981'); // Emerald
      document.documentElement.style.setProperty('--color-accent-dark', '#059669');
    } else if (league === 'atp') {
      document.documentElement.style.setProperty('--color-accent', '#eab308'); // Yellow
      document.documentElement.style.setProperty('--color-accent-dark', '#ca8a04');
    } else if (league === 'pga') {
      document.documentElement.style.setProperty('--color-accent', '#22c55e'); // Green
      document.documentElement.style.setProperty('--color-accent-dark', '#16a34a');
    } else if (league === 'ufc') {
      document.documentElement.style.setProperty('--color-accent', '#ef4444'); // Red
      document.documentElement.style.setProperty('--color-accent-dark', '#dc2626');
    } else {
      document.documentElement.style.setProperty('--color-accent', '#00FF00'); // Green (NBA)
      document.documentElement.style.setProperty('--color-accent-dark', '#00CC00');
    }
  }, [league]);

  const handleQuickAdd = React.useCallback((bet: string) => {
    setBets(prev => {
      if (!prev.includes(bet)) {
        return [...prev, bet];
      }
      return prev;
    });
  }, []);

  return (
    <div className="flex h-screen w-full bg-surface-0 text-primary overflow-hidden relative">
      <Terminal isOpen={isTerminalOpen} onClose={() => setIsTerminalOpen(false)} />
      
      {/* Mobile Header */}
      <div className="md:hidden absolute top-0 left-0 w-full h-16 bg-surface-1 border-b border-surface-4 z-40 flex items-center justify-between px-4">
        <div className="flex items-center gap-2 text-[var(--color-accent)]">
          <TrendingUp className="w-5 h-5" />
          <h1 className="font-bold text-lg tracking-tight">BetEdge AI</h1>
        </div>
        <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-2 text-secondary hover:text-primary">
          {isSidebarOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
        </button>
      </div>

      {/* Sidebar Overlay */}
      {isSidebarOpen && (
        <div 
          className="md:hidden fixed inset-0 bg-black/50 z-40"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={cn(
        "w-64 border-r border-surface-4 bg-surface-1 flex flex-col absolute md:relative z-50 h-full transition-transform duration-300 ease-in-out",
        isSidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
      )}>
        <div className="p-6 border-b border-surface-4 hidden md:block">
          <div className="flex items-center gap-2 text-[var(--color-accent)]">
            <TrendingUp className="w-6 h-6" />
            <h1 className="font-bold text-xl tracking-tight">BetEdge AI</h1>
          </div>
          <p className="text-xs text-tertiary mt-1 font-mono uppercase tracking-wider">Analytics Engine</p>
          <div className="mt-4">
            <select
              value={league}
              onChange={(e) => setLeague(e.target.value as League)}
              className="w-full bg-surface-2 border border-surface-5 text-primary text-sm font-bold uppercase tracking-wider py-2 px-3 rounded-lg focus:outline-none focus:border-[var(--color-accent)] transition-colors appearance-none cursor-pointer"
            >
              <option value="nfl">NFL</option>
              <option value="nba">NBA</option>
              <option value="mlb">MLB</option>
              <option value="nhl">NHL</option>
              <option value="college-football">NCAAF</option>
              <option value="mens-college-basketball">NCAAB</option>
              <option value="wnba">WNBA</option>
              <option value="eng.1">EPL (Soccer)</option>
              <option value="usa.1">MLS (Soccer)</option>
              <option value="atp">ATP (Tennis)</option>
              <option value="pga">PGA (Golf)</option>
              <option value="ufc">UFC (MMA)</option>
            </select>
          </div>
        </div>

        {/* Mobile League Toggle */}
        <div className="p-4 border-b border-surface-4 md:hidden">
          <p className="text-xs text-tertiary mb-2 font-mono uppercase tracking-wider">Analytics Engine</p>
          <select
            value={league}
            onChange={(e) => { setLeague(e.target.value as League); setIsSidebarOpen(false); }}
            className="w-full bg-surface-2 border border-surface-5 text-primary text-sm font-bold uppercase tracking-wider py-2 px-3 rounded-lg focus:outline-none focus:border-[var(--color-accent)] transition-colors appearance-none cursor-pointer"
          >
            <option value="nfl">NFL</option>
            <option value="nba">NBA</option>
            <option value="mlb">MLB</option>
            <option value="nhl">NHL</option>
            <option value="college-football">NCAAF</option>
            <option value="mens-college-basketball">NCAAB</option>
            <option value="wnba">WNBA</option>
            <option value="eng.1">EPL (Soccer)</option>
            <option value="usa.1">MLS (Soccer)</option>
            <option value="atp">ATP (Tennis)</option>
            <option value="pga">PGA (Golf)</option>
            <option value="ufc">UFC (MMA)</option>
          </select>
        </div>
        
        <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
          <button 
            onClick={() => { setActiveTab('today'); setIsSidebarOpen(false); }}
            className={cn(
              "w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors",
              activeTab === 'today' 
                ? "bg-surface-4 text-primary" 
                : "text-secondary hover:bg-surface-2 hover:text-primary"
            )}
          >
            <Calendar className="w-4 h-4" />
            Today's Games
          </button>
          <button 
            onClick={() => { setActiveTab('custom'); setIsSidebarOpen(false); }}
            className={cn(
              "w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors",
              activeTab === 'custom' 
                ? "bg-surface-4 text-primary" 
                : "text-secondary hover:bg-surface-2 hover:text-primary"
            )}
          >
            <Search className="w-4 h-4" />
            Custom Matchup
          </button>
          <button 
            onClick={() => { setActiveTab('parlay'); setIsSidebarOpen(false); }}
            className={cn(
              "w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors",
              activeTab === 'parlay' 
                ? "bg-surface-4 text-[var(--color-accent)]" 
                : "text-secondary hover:bg-surface-2 hover:text-[var(--color-accent)]"
            )}
          >
            <Zap className="w-4 h-4" />
            AI Best Bets Finder
          </button>
          <button 
            onClick={() => { setActiveTab('news'); setIsSidebarOpen(false); }}
            className={cn(
              "w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors",
              activeTab === 'news' 
                ? "bg-surface-4 text-primary" 
                : "text-secondary hover:bg-surface-2 hover:text-primary"
            )}
          >
            <Newspaper className="w-4 h-4" />
            Breaking News
          </button>
          <button 
            onClick={() => { setActiveTab('standings'); setIsSidebarOpen(false); }}
            className={cn(
              "w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors",
              activeTab === 'standings' 
                ? "bg-surface-4 text-primary" 
                : "text-secondary hover:bg-surface-2 hover:text-primary"
            )}
          >
            <List className="w-4 h-4" />
            Standings
          </button>
          <button 
            onClick={() => { setActiveTab('ask-ai'); setIsSidebarOpen(false); }}
            className={cn(
              "w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors",
              activeTab === 'ask-ai' 
                ? "bg-surface-4 text-[var(--color-accent)]" 
                : "text-secondary hover:bg-surface-2 hover:text-[var(--color-accent)]"
            )}
          >
            <MessageSquare className="w-4 h-4" />
            Ask AI
          </button>
          <button 
            onClick={() => { setActiveTab('bet-slip'); setIsSidebarOpen(false); }}
            className={cn(
              "w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors",
              activeTab === 'bet-slip' 
                ? "bg-surface-4 text-primary" 
                : "text-secondary hover:bg-surface-2 hover:text-primary"
            )}
          >
            <Receipt className="w-4 h-4" />
            Bet Slip
            {bets.length > 0 && (
              <span className="ml-auto bg-[var(--color-accent)] text-black text-[10px] font-bold px-2 py-0.5 rounded-full">
                {bets.length}
              </span>
            )}
          </button>
        </nav>
        
        <div className="p-4 border-t border-surface-4 flex flex-col gap-2">
          <div className="flex gap-2">
            <button 
              onClick={() => setIsTerminalOpen(!isTerminalOpen)}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-surface-2 hover:bg-surface-4 border border-surface-5 rounded-lg text-xs font-mono text-secondary hover:text-[var(--color-accent)] transition-colors"
            >
              <TerminalIcon className="w-4 h-4" />
              {isTerminalOpen ? 'Close' : 'Terminal'}
            </button>
            <button
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              className="flex items-center justify-center px-4 py-2 bg-surface-2 hover:bg-surface-4 border border-surface-5 rounded-lg text-secondary hover:text-[var(--color-accent)] transition-colors"
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
          <div className="bg-surface-2 rounded-lg p-4 border border-surface-4">
            <div className="flex items-center gap-2 text-secondary mb-2">
              <AlertCircle className="w-4 h-4" />
              <span className="text-xs font-semibold uppercase tracking-wider">Disclaimer</span>
            </div>
            <p className="text-[10px] text-tertiary leading-relaxed">
              Predictions are based on statistical probability and AI analysis. Betting involves risk. Please gamble responsibly.
            </p>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-full overflow-hidden relative pt-16 md:pt-0">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_0%,var(--color-accent)_0%,transparent_50%)] opacity-5 pointer-events-none" />
        
        <div className="flex-1 overflow-y-auto p-8 z-10">
          <div className={activeTab === 'today' ? 'block' : 'hidden'}>
            <TodaysGamesView bets={bets} setBets={setBets} league={league} isActive={activeTab === 'today'} />
          </div>
          <div className={activeTab === 'custom' ? 'block' : 'hidden'}>
            <CustomMatchupView bets={bets} setBets={setBets} league={league} />
          </div>
          <div className={activeTab === 'parlay' ? 'block' : 'hidden'}>
            <ParlayView bets={bets} setBets={setBets} league={league} />
          </div>
          <div className={activeTab === 'news' ? 'block' : 'hidden'}>
            <NewsView league={league} isActive={activeTab === 'news'} />
          </div>
          <div className={activeTab === 'standings' ? 'block' : 'hidden'}>
            <StandingsView league={league} isActive={activeTab === 'standings'} />
          </div>
          <div className={activeTab === 'ask-ai' ? 'block' : 'hidden'}>
            <AskAIView league={league} onAddBet={handleQuickAdd} />
          </div>
          <div className={activeTab === 'bet-slip' ? 'block' : 'hidden'}>
            <BetSlipView bets={bets} setBets={setBets} />
          </div>
        </div>
      </main>
    </div>
  );
}

function MLPredictionView({ prediction, homeTeam, awayTeam }: { prediction?: PredictionResult, homeTeam: string, awayTeam: string }) {
  if (!prediction) return null;

  return (
    <div className="bg-surface-1 border border-surface-4 rounded-xl p-8 mb-8 relative overflow-hidden">
      <div className="absolute top-0 right-0 p-4 opacity-10">
        <TrendingUp className="w-24 h-24" />
      </div>
      
      <div className="flex items-center gap-3 mb-6 border-b border-surface-4 pb-4">
        <Zap className="w-5 h-5 text-yellow-500" />
        <h3 className="text-lg font-semibold uppercase tracking-wider">ML Model Prediction</h3>
        <span className="ml-auto text-[10px] bg-yellow-500/10 text-yellow-500 px-2 py-0.5 rounded border border-yellow-500/20 font-mono">BETA</span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="space-y-4">
          <div className="text-xs text-tertiary uppercase font-mono tracking-widest">Win Probability</div>
          <div className="flex items-end gap-2">
            <span className="text-4xl font-bold text-primary">{(prediction.winProbability * 100).toFixed(1)}%</span>
            <span className="text-sm text-tertiary mb-1">for {homeTeam}</span>
          </div>
          <div className="w-full bg-surface-4 h-2 rounded-full overflow-hidden">
            <div 
              className="h-full bg-yellow-500 transition-all duration-1000" 
              style={{ width: `${prediction.winProbability * 100}%` }}
            />
          </div>
        </div>

        <div className="space-y-4">
          <div className="text-xs text-tertiary uppercase font-mono tracking-widest">Projected Score</div>
          <div className="flex items-center gap-4">
            <div className="text-center">
              <div className="text-2xl font-bold text-primary">{prediction.projectedScore.home}</div>
              <div className="text-[10px] text-tertiary uppercase">{homeTeam}</div>
            </div>
            <div className="text-quaternary">-</div>
            <div className="text-center">
              <div className="text-2xl font-bold text-primary">{prediction.projectedScore.away}</div>
              <div className="text-[10px] text-tertiary uppercase">{awayTeam}</div>
            </div>
          </div>
          <div className="text-xs text-secondary italic">
            Projected Margin: {Math.abs(prediction.projectedScore.home - prediction.projectedScore.away)} pts
          </div>
        </div>

        <div className="space-y-4">
          <div className="text-xs text-tertiary uppercase font-mono tracking-widest">Model Verdict</div>
          <div className="text-xl font-bold text-yellow-500">{prediction.recommendation}</div>
          <div className="flex items-center gap-2">
            <div className="text-xs text-tertiary uppercase font-mono">Confidence:</div>
            <div className="flex gap-0.5">
              {[...Array(5)].map((_, i) => (
                <div 
                  key={i} 
                  className={cn(
                    "w-3 h-1 rounded-full",
                    i < Math.round(prediction.confidence * 5) ? "bg-yellow-500" : "bg-surface-4"
                  )} 
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-8 pt-6 border-t border-surface-4">
        <div className="text-xs text-tertiary uppercase font-mono tracking-widest mb-4">Key Model Factors</div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {prediction.keyFactors.map((factor, i) => (
            <div key={i} className="flex items-center gap-2 text-xs text-secondary">
              <CheckCircle2 className="w-3 h-3 text-yellow-500/50" />
              {factor}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function LiveOddsTracker({ odds }: { odds?: ESPNOdds }) {
  if (!odds) return null;

  const renderLineMovement = (open?: string, close?: string, label?: string) => {
    if (!open || !close) return <span className="text-secondary font-mono text-sm">{close || open || '-'}</span>;
    
    const openVal = parseFloat(open.replace(/[^\d.-]/g, ''));
    const closeVal = parseFloat(close.replace(/[^\d.-]/g, ''));
    
    let color = "text-secondary";
    let icon = null;
    
    if (closeVal > openVal) {
      color = "text-green-500";
      icon = <TrendingUp className="w-3 h-3 inline mr-1" />;
    } else if (closeVal < openVal) {
      color = "text-red-500";
      icon = <TrendingUp className="w-3 h-3 inline mr-1 rotate-180" />;
    }

    return (
      <div className="flex flex-col items-end">
        <span className={`font-mono font-bold ${color}`}>
          {icon}{close}
        </span>
        <span className="text-[10px] text-tertiary font-mono">Open: {open}</span>
      </div>
    );
  };

  return (
    <div className="bg-surface-2 border border-surface-5 rounded-xl p-6 mb-8">
      <div className="flex items-center justify-between mb-4 border-b border-surface-5 pb-3">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-[var(--color-accent)]" />
          <h4 className="font-semibold uppercase tracking-wider text-sm">Live Odds & Line Movement</h4>
        </div>
        <span className="text-xs text-tertiary font-mono">Powered by {odds.provider || 'ESPN'}</span>
      </div>
      
      <div className="grid grid-cols-4 gap-4 text-sm">
        <div className="text-tertiary font-mono text-xs uppercase tracking-wider pb-2 border-b border-surface-5">Market</div>
        <div className="text-right text-tertiary font-mono text-xs uppercase tracking-wider pb-2 border-b border-surface-5">Moneyline</div>
        <div className="text-right text-tertiary font-mono text-xs uppercase tracking-wider pb-2 border-b border-surface-5">Spread</div>
        <div className="text-right text-tertiary font-mono text-xs uppercase tracking-wider pb-2 border-b border-surface-5">Total</div>
        
        {/* Away Team Row */}
        <div className="font-semibold text-gray-300 py-2">Away</div>
        <div className="text-right py-2">{renderLineMovement(odds.moneyline?.away?.open, odds.moneyline?.away?.close)}</div>
        <div className="text-right py-2">{renderLineMovement(odds.spread?.away?.openLine, odds.spread?.away?.closeLine)}</div>
        <div className="text-right py-2">{renderLineMovement(odds.total?.over?.openLine, odds.total?.over?.closeLine)}</div>
        
        {/* Home Team Row */}
        <div className="font-semibold text-gray-300 py-2">Home</div>
        <div className="text-right py-2">{renderLineMovement(odds.moneyline?.home?.open, odds.moneyline?.home?.close)}</div>
        <div className="text-right py-2">{renderLineMovement(odds.spread?.home?.openLine, odds.spread?.home?.closeLine)}</div>
        <div className="text-right py-2">{renderLineMovement(odds.total?.under?.openLine, odds.total?.under?.closeLine)}</div>
      </div>
    </div>
  );
}

const TodaysGamesView = React.memo(function TodaysGamesView({ bets, setBets, league, isActive }: { bets: string[], setBets: React.Dispatch<React.SetStateAction<string[]>>, league: League, isActive: boolean }) {
  const [games, setGames] = useState<NBAGame[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedGame, setSelectedGame] = useState<NBAGame | null>(null);
  const [analysis, setAnalysis] = useState<string>('');
  const [analyzing, setAnalyzing] = useState(false);
  const [gameDetails, setGameDetails] = useState<string>('');
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [homeRoster, setHomeRoster] = useState<string[]>([]);
  const [awayRoster, setAwayRoster] = useState<string[]>([]);

  const fetchGames = async (force: boolean = false, silent: boolean = false) => {
    if (!silent) {
      setLoading(true);
      setSelectedGame(null);
    }
    try {
      const data = await getTodaysGames(league, force);
      setGames(data);
      if (silent) {
        setSelectedGame(prev => {
          if (!prev) return null;
          const updatedGame = data.find(g => g.homeTeamId === prev.homeTeamId && g.awayTeamId === prev.awayTeamId);
          return updatedGame ? { ...updatedGame, mlPrediction: prev.mlPrediction } : prev;
        });
      }
    } catch (error) {
      console.error(error);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    if (!isActive) return;
    fetchGames();
    
    // Periodically fetch live odds updates every 30 seconds
    const intervalId = setInterval(() => {
      fetchGames(true, true);
    }, 30000);
    
    return () => clearInterval(intervalId);
  }, [league, isActive]);

  const handleSelectGame = async (game: NBAGame) => {
    setSelectedGame(game);
    setAnalysis('');
    setGameDetails('');
    setHomeRoster([]);
    setAwayRoster([]);
    setLoadingDetails(true);
    try {
      const predictionPromise = predictGameOutcome({
        id: game.homeTeamId || '0',
        name: `${game.awayTeam} @ ${game.homeTeam}`,
        date: new Date().toISOString(),
        homeTeam: { id: game.homeTeamId || '0', name: game.homeTeam, homeAway: 'home' },
        awayTeam: { id: game.awayTeamId || '0', name: game.awayTeam, homeAway: 'away' },
        odds: game.detailedOdds
      }, league);

      const detailsPromise = getGameDetails(game.homeTeam, game.awayTeam, game.homeTeamId, game.awayTeamId, game.detailedOdds, league);
      const homeRosterPromise = game.homeTeamId ? getESPNRoster(game.homeTeamId, league) : Promise.resolve([]);
      const awayRosterPromise = game.awayTeamId ? getESPNRoster(game.awayTeamId, league) : Promise.resolve([]);

      predictionPromise.then(prediction => {
        setSelectedGame(prev => prev ? { ...prev, mlPrediction: prediction } : null);
      }).catch(console.error);

      const [details, home, away] = await Promise.all([
        detailsPromise,
        homeRosterPromise,
        awayRosterPromise
      ]);
      
      setGameDetails(details);
      setHomeRoster(home);
      setAwayRoster(away);
    } catch (error) {
      setGameDetails('Failed to load game details.');
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleAnalyze = async (game: NBAGame) => {
    setSelectedGame(game);
    setAnalyzing(true);
    setAnalysis('');
    try {
      const result = await analyzeMatchup(game.homeTeam, game.awayTeam, game.homeTeamId, game.awayTeamId, game.detailedOdds, league);
      setAnalysis(result);
    } catch (error) {
      setAnalysis('Failed to generate analysis. Please try again.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleQuickAdd = React.useCallback((bet: string) => {
    setBets(prev => {
      if (!prev.includes(bet)) {
        return [...prev, bet];
      }
      return prev;
    });
  }, [setBets]);

  if (loading) {
    return (
      <div className="h-full flex flex-col items-center justify-center text-tertiary space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-[var(--color-accent)]" />
        <p className="font-mono text-sm uppercase tracking-widest">Scanning Sportsbooks...</p>
      </div>
    );
  }

  if (selectedGame) {
    return (
      <div className="max-w-4xl mx-auto animate-in fade-in duration-300">
        <button 
          onClick={() => setSelectedGame(null)}
          className="mb-6 text-sm text-secondary hover:text-primary flex items-center gap-2 transition-colors"
        >
          ← Back to Schedule
        </button>
        
        <div className="bg-surface-3 border border-surface-5 rounded-xl p-8 mb-8 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-[var(--color-accent)] to-transparent opacity-50" />
          
          <div className="flex items-center justify-between mb-8">
            <div className="text-center flex-1">
              <p className="text-sm text-tertiary font-mono uppercase tracking-widest mb-2">Away</p>
              <h2 className="text-3xl font-bold">{selectedGame.awayTeam}</h2>
            </div>
            <div className="px-8 text-center">
              <div className="text-[var(--color-accent)] font-mono font-bold text-xl mb-1">VS</div>
              <p className="text-xs text-tertiary font-mono">{selectedGame.time}</p>
            </div>
            <div className="text-center flex-1">
              <p className="text-sm text-tertiary font-mono uppercase tracking-widest mb-2">Home</p>
              <h2 className="text-3xl font-bold">{selectedGame.homeTeam}</h2>
            </div>
          </div>

          {(selectedGame.moneylineHome || selectedGame.spread) && (
            <div className="grid grid-cols-3 gap-4 pt-6 border-t border-surface-5">
              <div className="text-center">
                <p className="text-xs text-tertiary font-mono uppercase mb-1">Moneyline</p>
                <p className="font-mono text-sm">
                  <span className="text-secondary">{selectedGame.awayTeam}:</span> {selectedGame.moneylineAway || '-'} <br/>
                  <span className="text-secondary">{selectedGame.homeTeam}:</span> {selectedGame.moneylineHome || '-'}
                </p>
              </div>
              <div className="text-center border-l border-r border-surface-5">
                <p className="text-xs text-tertiary font-mono uppercase mb-1">Spread</p>
                <p className="font-mono text-sm">{selectedGame.spread || '-'}</p>
              </div>
              <div className="text-center">
                <p className="text-xs text-tertiary font-mono uppercase mb-1">Over/Under</p>
                <p className="font-mono text-sm">{selectedGame.overUnder || '-'}</p>
              </div>
            </div>
          )}
        </div>

        <div className="bg-surface-1 border border-surface-4 rounded-xl p-8 mb-8">
          <div className="flex items-center gap-3 mb-6 border-b border-surface-4 pb-4">
            <Activity className="w-5 h-5 text-[var(--color-accent)]" />
            <h3 className="text-lg font-semibold uppercase tracking-wider">Game Details & Stats</h3>
          </div>
          
          <LiveOddsTracker odds={selectedGame.detailedOdds} />
          
          <MLPredictionView 
            prediction={selectedGame.mlPrediction} 
            homeTeam={selectedGame.homeTeam} 
            awayTeam={selectedGame.awayTeam} 
          />
          
          {loadingDetails ? (
            <div className="flex flex-col items-center justify-center py-12 text-tertiary space-y-4">
              <Loader2 className="w-6 h-6 animate-spin text-[var(--color-accent)]" />
              <p className="font-mono text-xs uppercase tracking-widest">Fetching Game Details...</p>
            </div>
          ) : (
            <div className="markdown-body">
              <MarkdownWithBets content={gameDetails} onAddBet={handleQuickAdd} />
            </div>
          )}
        </div>

        <div className="bg-surface-1 border border-surface-4 rounded-xl p-8">
          <div className="flex items-center justify-between mb-6 border-b border-surface-4 pb-4">
            <div className="flex items-center gap-3">
              <Zap className="w-5 h-5 text-[var(--color-accent)]" />
              <h3 className="text-lg font-semibold uppercase tracking-wider">AI Betting Analysis</h3>
            </div>
            {!analysis && !analyzing && (
              <button 
                onClick={() => handleAnalyze(selectedGame)}
                className="px-4 py-2 bg-[var(--color-accent)]/10 hover:bg-[var(--color-accent)]/20 text-[var(--color-accent)] border border-[var(--color-accent)]/20 rounded-lg text-sm font-bold transition-colors"
              >
                Generate Analysis
              </button>
            )}
          </div>
          
          {analyzing ? (
            <div className="flex flex-col items-center justify-center py-12 text-tertiary space-y-4">
              <Loader2 className="w-6 h-6 animate-spin text-[var(--color-accent)]" />
              <p className="font-mono text-xs uppercase tracking-widest">Running Predictive Models...</p>
            </div>
          ) : analysis ? (
            <div className="markdown-body">
              <MarkdownWithBets content={analysis} onAddBet={handleQuickAdd} />
            </div>
          ) : (
            <div className="text-center text-tertiary py-8">
              Click "Generate Analysis" to get AI-powered betting recommendations for this matchup.
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-tight mb-2">Upcoming Slate</h2>
          <p className="text-secondary">Select a game to generate a statistically probable betting analysis.</p>
        </div>
        <button 
          onClick={() => fetchGames(true)}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 bg-surface-2 hover:bg-surface-4 border border-surface-5 rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
        >
          <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
          Refresh
        </button>
      </div>

      {games.length === 0 ? (
        <div className="bg-surface-2 border border-surface-5 rounded-xl p-12 text-center">
          <p className="text-secondary">No games found for today, or unable to fetch schedule.</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {games.map((game, idx) => (
            <div 
              key={idx}
              className="group bg-surface-1 border border-surface-4 hover:border-[var(--color-accent)] rounded-xl p-6 transition-all flex flex-col md:flex-row items-center justify-between gap-6"
            >
              <div className="flex items-center gap-8 flex-1 w-full">
                <div className="w-24 text-sm text-tertiary font-mono">{game.time}</div>
                <div className="flex-1 grid grid-cols-[1fr_auto_1fr] items-center gap-6">
                  <div className="flex items-center justify-end gap-3">
                    <div className="text-right font-semibold text-lg group-hover:text-primary transition-colors">{game.awayTeam}</div>
                    {game.awayTeamLogo && (
                      <img src={game.awayTeamLogo} alt={game.awayTeam} className="w-8 h-8 object-contain" referrerPolicy="no-referrer" />
                    )}
                  </div>
                  <div className="text-xs text-quaternary font-mono">@</div>
                  <div className="flex items-center justify-start gap-3">
                    {game.homeTeamLogo && (
                      <img src={game.homeTeamLogo} alt={game.homeTeam} className="w-8 h-8 object-contain" referrerPolicy="no-referrer" />
                    )}
                    <div className="text-left font-semibold text-lg group-hover:text-primary transition-colors">{game.homeTeam}</div>
                  </div>
                </div>
              </div>
                            <div className="flex flex-col gap-2 w-full md:w-auto">
                <div className="flex items-center gap-2">
                   <button onClick={() => handleQuickAdd(`${game.awayTeam} ML ${game.moneylineAway || ''}`)} className="flex flex-col items-center justify-center px-3 py-1.5 bg-surface-2 hover:bg-surface-4 border border-surface-5 rounded text-xs font-mono text-gray-300 hover:text-[var(--color-accent)] transition-colors min-w-[80px]">
                     <span className="text-[10px] text-tertiary mb-0.5">ML</span>
                     <span className="font-bold">{game.moneylineAway || '-'}</span>
                   </button>
                   <button onClick={() => handleQuickAdd(game.detailedOdds?.spread?.away?.closeOdds ? `${game.awayTeam} ${game.spread || ''} (${game.detailedOdds.spread.away.closeOdds})` : `${game.awayTeam} ${game.spread || ''}`)} className="flex flex-col items-center justify-center px-3 py-1.5 bg-surface-2 hover:bg-surface-4 border border-surface-5 rounded text-xs font-mono text-gray-300 hover:text-[var(--color-accent)] transition-colors min-w-[80px]">
                     <span className="text-[10px] text-tertiary mb-0.5">Spread</span>
                     <span className="font-bold">{game.spread || '-'}</span>
                   </button>
                   <button onClick={() => handleQuickAdd(game.detailedOdds?.total?.over?.closeOdds ? `${game.awayTeam} vs ${game.homeTeam} Over ${game.overUnder || ''} (${game.detailedOdds.total.over.closeOdds})` : `${game.awayTeam} vs ${game.homeTeam} Over ${game.overUnder || ''}`)} className="flex flex-col items-center justify-center px-3 py-1.5 bg-surface-2 hover:bg-surface-4 border border-surface-5 rounded text-xs font-mono text-gray-300 hover:text-[var(--color-accent)] transition-colors min-w-[80px]">
                     <span className="text-[10px] text-tertiary mb-0.5">Total (O)</span>
                     <span className="font-bold">{game.overUnder || '-'}</span>
                   </button>
                </div>
                <div className="flex items-center gap-2">
                   <button onClick={() => handleQuickAdd(`${game.homeTeam} ML ${game.moneylineHome || ''}`)} className="flex flex-col items-center justify-center px-3 py-1.5 bg-surface-2 hover:bg-surface-4 border border-surface-5 rounded text-xs font-mono text-gray-300 hover:text-[var(--color-accent)] transition-colors min-w-[80px]">
                     <span className="text-[10px] text-tertiary mb-0.5">ML</span>
                     <span className="font-bold">{game.moneylineHome || '-'}</span>
                   </button>
                   <button onClick={() => handleQuickAdd(game.detailedOdds?.spread?.home?.closeOdds ? `${game.homeTeam} ${game.spread ? (game.spread.startsWith('-') ? game.spread.replace('-','+') : '-' + game.spread.replace('+','')) : ''} (${game.detailedOdds.spread.home.closeOdds})` : `${game.homeTeam} ${game.spread ? (game.spread.startsWith('-') ? game.spread.replace('-','+') : '-' + game.spread.replace('+','')) : ''}`)} className="flex flex-col items-center justify-center px-3 py-1.5 bg-surface-2 hover:bg-surface-4 border border-surface-5 rounded text-xs font-mono text-gray-300 hover:text-[var(--color-accent)] transition-colors min-w-[80px]">
                     <span className="text-[10px] text-tertiary mb-0.5">Spread</span>
                     <span className="font-bold">{game.spread ? (game.spread.startsWith('-') ? game.spread.replace('-','+') : '-' + game.spread.replace('+','')) : '-'}</span>
                   </button>
                   <button onClick={() => handleQuickAdd(game.detailedOdds?.total?.under?.closeOdds ? `${game.awayTeam} vs ${game.homeTeam} Under ${game.overUnder || ''} (${game.detailedOdds.total.under.closeOdds})` : `${game.awayTeam} vs ${game.homeTeam} Under ${game.overUnder || ''}`)} className="flex flex-col items-center justify-center px-3 py-1.5 bg-surface-2 hover:bg-surface-4 border border-surface-5 rounded text-xs font-mono text-gray-300 hover:text-[var(--color-accent)] transition-colors min-w-[80px]">
                     <span className="text-[10px] text-tertiary mb-0.5">Total (U)</span>
                     <span className="font-bold">{game.overUnder || '-'}</span>
                   </button>
                </div>
              </div>
              
              <button 
                onClick={() => handleSelectGame(game)}
                className="w-full md:w-auto px-4 py-3 bg-[var(--color-accent)]/10 hover:bg-[var(--color-accent)]/20 text-[var(--color-accent)] border border-[var(--color-accent)]/20 rounded-lg text-sm font-bold transition-colors whitespace-nowrap flex items-center justify-center gap-2"
              >
                <Activity className="w-4 h-4" />
                View Details
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
});

const CustomMatchupView = React.memo(function CustomMatchupView({ bets, setBets, league }: { bets: string[], setBets: React.Dispatch<React.SetStateAction<string[]>>, league: League }) {
  const [homeTeam, setHomeTeam] = useState('');
  const [awayTeam, setAwayTeam] = useState('');
  const [analysis, setAnalysis] = useState('');
  const [analyzing, setAnalyzing] = useState(false);

  const handleQuickAdd = React.useCallback((bet: string) => {
    setBets(prev => {
      if (!prev.includes(bet)) {
        return [...prev, bet];
      }
      return prev;
    });
  }, [setBets]);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!homeTeam || !awayTeam) return;
    
    setAnalyzing(true);
    setAnalysis('');
    try {
      const result = await analyzeMatchup(homeTeam, awayTeam, undefined, undefined, undefined, league);
      setAnalysis(result);
    } catch (error) {
      setAnalysis('Failed to generate analysis. Please try again.');
    } finally {
      setAnalyzing(false);
    }
  };

  const getLeagueDisplayName = (l: League) => {
    const map: Record<League, string> = {
      nba: 'NBA', nhl: 'NHL', mlb: 'MLB', nfl: 'NFL', 'college-football': 'NCAAF',
      'mens-college-basketball': 'NCAAB', wnba: 'WNBA', 'eng.1': 'EPL', 'usa.1': 'MLS',
      atp: 'ATP', pga: 'PGA', ufc: 'UFC'
    };
    return map[l] || 'NCAA';
  };

  const getLeagueEntityName = (l: League) => {
    if (l === 'atp') return 'players';
    if (l === 'pga') return 'golfers';
    if (l === 'ufc') return 'fighters';
    return 'teams';
  };

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-8">
        <h2 className="text-3xl font-bold tracking-tight mb-2">Custom Matchup</h2>
        <p className="text-secondary">Enter any two {getLeagueDisplayName(league)} {getLeagueEntityName(league)} to generate a predictive betting analysis.</p>
      </div>

      <form onSubmit={handleAnalyze} className="bg-surface-1 border border-surface-4 rounded-xl p-6 mb-8 flex items-end gap-4">
        <div className="flex-1">
          <label className="block text-xs font-mono text-tertiary uppercase tracking-wider mb-2">Away Team</label>
          <input 
            type="text" 
            value={awayTeam}
            onChange={(e) => setAwayTeam(e.target.value)}
            placeholder="e.g. Lakers"
            className="w-full bg-surface-2 border border-surface-5 rounded-lg px-4 py-3 text-primary focus:outline-none focus:border-[var(--color-accent)] transition-colors font-sans"
            required
          />
        </div>
        <div className="pb-3 text-quaternary font-mono font-bold">@</div>
        <div className="flex-1">
          <label className="block text-xs font-mono text-tertiary uppercase tracking-wider mb-2">Home Team</label>
          <input 
            type="text" 
            value={homeTeam}
            onChange={(e) => setHomeTeam(e.target.value)}
            placeholder="e.g. Celtics"
            className="w-full bg-surface-2 border border-surface-5 rounded-lg px-4 py-3 text-primary focus:outline-none focus:border-[var(--color-accent)] transition-colors font-sans"
            required
          />
        </div>
        <button 
          type="submit"
          disabled={analyzing || !homeTeam || !awayTeam}
          className="bg-[var(--color-accent)] hover:bg-[var(--color-accent-dark)] text-black font-bold px-8 py-3 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
        >
          {analyzing ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Activity className="w-5 h-5" />
          )}
          Analyze
        </button>
      </form>

      {analysis && (
        <div className="bg-surface-1 border border-surface-4 rounded-xl p-8 animate-in fade-in duration-300">
          <div className="flex items-center gap-3 mb-6 border-b border-surface-4 pb-4">
            <Activity className="w-5 h-5 text-[var(--color-accent)]" />
            <h3 className="text-lg font-semibold uppercase tracking-wider">AI Betting Analysis</h3>
          </div>
          <div className="markdown-body">
            <MarkdownWithBets content={analysis} onAddBet={handleQuickAdd} />
          </div>
        </div>
      )}
    </div>
  );
});

const ParlayView = React.memo(function ParlayView({ bets, setBets, league }: { bets: string[], setBets: React.Dispatch<React.SetStateAction<string[]>>, league: League }) {
  const [analysis, setAnalysis] = useState('');
  const [analyzingType, setAnalyzingType] = useState<'standard' | 'high-risk' | null>(null);

  const handleQuickAdd = React.useCallback((bet: string) => {
    setBets(prev => {
      if (!prev.includes(bet)) {
        return [...prev, bet];
      }
      return prev;
    });
  }, [setBets]);

  const handleGenerate = async (type: 'standard' | 'high-risk') => {
    setAnalyzingType(type);
    setAnalysis('');
    try {
      const result = await generateParlay(league, type);
      setAnalysis(result);
    } catch (error) {
      setAnalysis('Failed to generate parlay. Please try again.');
    } finally {
      setAnalyzingType(null);
    }
  };

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-8 text-center">
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-[var(--color-accent)]/10 text-[var(--color-accent)] mb-6">
          <Zap className="w-8 h-8" />
        </div>
        <h2 className="text-4xl font-bold tracking-tight mb-4">AI Best Bets Finder</h2>
        <p className="text-secondary max-w-xl mx-auto">
          Let our predictive models do the heavy lifting. We'll analyze today's entire slate, player trends, and injuries to find the top 3 most statistically probable bets for EACH game.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row justify-center gap-4 mb-12">
        <button 
          onClick={() => handleGenerate('standard')}
          disabled={analyzingType !== null}
          className="group relative bg-[var(--color-accent)] hover:bg-[var(--color-accent-dark)] text-black font-bold px-8 py-4 rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3 overflow-hidden shadow-lg hover:scale-[1.02] active:scale-[0.98]"
          style={{ boxShadow: '0 0 40px var(--color-accent)' }}
        >
          <div className="absolute inset-0 bg-white/20 translate-y-full group-hover:translate-y-0 transition-transform duration-300 ease-out" />
          {analyzingType === 'standard' ? (
            <>
              <Loader2 className="w-6 h-6 animate-spin relative z-10" />
              <span className="relative z-10 text-lg">Crunching Data...</span>
            </>
          ) : (
            <>
              <Zap className="w-6 h-6 relative z-10" />
              <span className="relative z-10 text-lg">Find Safe Bets</span>
            </>
          )}
        </button>

        <button 
          onClick={() => handleGenerate('high-risk')}
          disabled={analyzingType !== null}
          className="group relative bg-surface-2 hover:bg-surface-4 border border-red-500/30 hover:border-red-500/60 text-primary font-bold px-8 py-4 rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3 overflow-hidden shadow-[0_0_20px_rgba(239,68,68,0.1)] hover:shadow-[0_0_40px_rgba(239,68,68,0.3)]"
        >
          <div className="absolute inset-0 bg-red-500/10 translate-y-full group-hover:translate-y-0 transition-transform duration-300 ease-out" />
          {analyzingType === 'high-risk' ? (
            <>
              <Loader2 className="w-6 h-6 animate-spin relative z-10 text-red-500" />
              <span className="relative z-10 text-lg text-red-500">Finding Longshots...</span>
            </>
          ) : (
            <>
              <Flame className="w-6 h-6 relative z-10 text-red-500" />
              <span className="relative z-10 text-lg">Find High-Risk/Unique Bets</span>
            </>
          )}
        </button>
      </div>

      {analysis && (
        <div className="bg-surface-1 border border-surface-4 rounded-xl p-8 animate-in fade-in slide-in-from-bottom-4 duration-500 relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-[var(--color-accent)] to-transparent opacity-50" />
          
          <div className="flex items-center gap-3 mb-8 border-b border-surface-4 pb-4">
            <Activity className="w-6 h-6 text-[var(--color-accent)]" />
            <h3 className="text-xl font-semibold uppercase tracking-wider">Recommended Play</h3>
          </div>
          
          <div className="markdown-body text-lg">
            <MarkdownWithBets content={analysis} onAddBet={handleQuickAdd} />
          </div>
        </div>
      )}
    </div>
  );
});

const NewsView = React.memo(function NewsView({ league, isActive }: { league: League, isActive: boolean }) {
  const [news, setNews] = useState('');
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('News & Injuries');

  const fetchNews = async (force: boolean = false) => {
    setLoading(true);
    try {
      const result = await getBreakingNews(league, category, force);
      setNews(result);
    } catch (error) {
      setNews('Failed to fetch breaking news. Please try again later.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isActive) {
      fetchNews();
    }
  }, [league, category, isActive]);

  const categories = ['News & Injuries', 'Injuries Only', 'Lineup Changes', 'Rumors'];

  return (
    <div className="max-w-4xl mx-auto">
      <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <Newspaper className="w-8 h-8 text-[var(--color-accent)]" />
            <h2 className="text-3xl font-bold tracking-tight">Breaking News & Injuries</h2>
          </div>
          <p className="text-secondary">Latest updates that could impact today's betting lines.</p>
        </div>
        <button 
          onClick={() => fetchNews(true)}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 bg-surface-2 hover:bg-surface-4 border border-surface-5 rounded-lg text-sm font-medium transition-colors disabled:opacity-50 self-start md:self-auto"
        >
          <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
          Refresh
        </button>
      </div>

      <div className="flex overflow-x-auto pb-4 mb-4 gap-2 scrollbar-hide">
        {categories.map((cat) => (
          <button
            key={cat}
            onClick={() => setCategory(cat)}
            className={cn(
              "px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-colors border",
              category === cat 
                ? "bg-[var(--color-accent)] text-black border-[var(--color-accent)]" 
                : "bg-surface-2 text-secondary border-surface-5 hover:text-primary hover:border-surface-7"
            )}
          >
            {cat}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="bg-surface-1 border border-surface-4 rounded-xl p-12 flex flex-col items-center justify-center text-tertiary space-y-4">
          <Loader2 className="w-8 h-8 animate-spin text-[var(--color-accent)]" />
          <p className="font-mono text-sm uppercase tracking-widest">Scanning News Sources...</p>
        </div>
      ) : (
        <div className="bg-surface-1 border border-surface-4 rounded-xl p-8 animate-in fade-in duration-300">
          <div className="markdown-body">
            <CustomMarkdown>{news}</CustomMarkdown>
          </div>
        </div>
      )}
    </div>
  );
});

const StandingsView = React.memo(function StandingsView({ league, isActive }: { league: League, isActive: boolean }) {
  const [standings, setStandings] = useState<{ name: string; standings: ESPNStanding[] }[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortConfig, setSortConfig] = useState<{ key: keyof ESPNStanding['stats'] | 'team'; direction: 'asc' | 'desc' } | null>(null);

  const fetchStandings = async (force: boolean = false) => {
    setLoading(true);
    const data = await getESPNStandings(league, force);
    setStandings(data);
    setLoading(false);
  };

  useEffect(() => {
    if (isActive) {
      fetchStandings();
    }
  }, [league, isActive]);

  const handleSort = (key: keyof ESPNStanding['stats'] | 'team') => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const getSortedStandings = (conferenceStandings: ESPNStanding[]) => {
    if (!sortConfig) return conferenceStandings;

    return [...conferenceStandings].sort((a, b) => {
      let aValue: any;
      let bValue: any;

      if (sortConfig.key === 'team') {
        aValue = a.team.displayName;
        bValue = b.team.displayName;
      } else {
        aValue = a.stats[sortConfig.key];
        bValue = b.stats[sortConfig.key];
      }

      if (aValue < bValue) {
        return sortConfig.direction === 'asc' ? -1 : 1;
      }
      if (aValue > bValue) {
        return sortConfig.direction === 'asc' ? 1 : -1;
      }
      return 0;
    });
  };

  const sortedStandings = React.useMemo(() => {
    return standings.map(conference => ({
      ...conference,
      standings: getSortedStandings(conference.standings)
    }));
  }, [standings, sortConfig]);

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-secondary h-full">
        <Loader2 className="w-8 h-8 animate-spin mb-4 text-[var(--color-accent)]" />
        <p className="font-mono uppercase tracking-widest text-sm">Loading Standings...</p>
      </div>
    );
  }

  const getLeagueDisplayName = (l: League) => {
    const map: Record<League, string> = {
      nba: 'NBA', nhl: 'NHL', mlb: 'MLB', nfl: 'NFL', 'college-football': 'NCAAF',
      'mens-college-basketball': 'NCAAB', wnba: 'WNBA', 'eng.1': 'EPL', 'usa.1': 'MLS',
      atp: 'ATP', pga: 'PGA', ufc: 'UFC'
    };
    return map[l] || 'NCAA';
  };

  const getLeagueEntityName = (l: League) => {
    if (l === 'atp') return 'player';
    if (l === 'pga') return 'golfer';
    if (l === 'ufc') return 'fighter';
    return 'team';
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 md:p-8 bg-surface-0">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight uppercase">Current Standings</h2>
            <p className="text-secondary text-sm mt-1">Real-time {getLeagueDisplayName(league)} {getLeagueEntityName(league)} standings</p>
          </div>
          <button 
            onClick={() => fetchStandings(true)}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 bg-surface-2 hover:bg-surface-4 border border-surface-5 rounded-lg text-sm font-medium transition-colors disabled:opacity-50"
          >
            <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
            Refresh
          </button>
        </div>

        {sortedStandings.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center border border-surface-4 rounded-xl bg-surface-1">
            <AlertCircle className="w-12 h-12 text-quaternary mb-4" />
            <h3 className="text-xl font-bold mb-2">No Standings Available</h3>
            <p className="text-secondary">Standings data is currently unavailable for {getLeagueDisplayName(league)}.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {sortedStandings.map((conference, idx) => (
              <div key={idx} className="bg-surface-1 border border-surface-4 rounded-xl overflow-hidden">
                <div className="p-4 border-b border-surface-4 bg-surface-2">
                  <h3 className="font-semibold text-sm uppercase tracking-wider">{conference.name}</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left text-gray-300">
                    <thead className="text-xs text-tertiary uppercase bg-surface-1 border-b border-surface-4">
                      <tr>
                        <th scope="col" className="px-4 py-3 font-mono cursor-pointer hover:text-primary" onClick={() => handleSort('team')}>Team</th>
                        <th scope="col" className="px-4 py-3 font-mono text-right cursor-pointer hover:text-primary" onClick={() => handleSort('wins')}>W-L</th>
                        <th scope="col" className="px-4 py-3 font-mono text-right cursor-pointer hover:text-primary" onClick={() => handleSort('winPercent')}>PCT</th>
                        <th scope="col" className="px-4 py-3 font-mono text-right cursor-pointer hover:text-primary" onClick={() => handleSort('gamesBehind')}>GB</th>
                        <th scope="col" className="px-4 py-3 font-mono text-right cursor-pointer hover:text-primary" onClick={() => handleSort('streak')}>STRK</th>
                        <th scope="col" className="px-4 py-3 font-mono text-right cursor-pointer hover:text-primary" onClick={() => handleSort('l10')}>L10</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#1a1a1a]">
                      {conference.standings.map((team, tIdx) => (
                        <tr key={team.team.id} className="hover:bg-surface-2 transition-colors">
                          <td className="px-4 py-3 font-medium text-primary flex items-center gap-3">
                            <span className="text-tertiary font-mono text-xs w-4">{tIdx + 1}</span>
                            {team.team.logo && <img src={team.team.logo} alt={team.team.name} className="w-6 h-6 object-contain" referrerPolicy="no-referrer" />}
                            <span className="truncate max-w-[120px] md:max-w-[200px]">{team.team.displayName}</span>
                          </td>
                          <td className="px-4 py-3 text-right font-mono">{team.stats.wins}-{team.stats.losses}</td>
                          <td className="px-4 py-3 text-right font-mono">{team.stats.winPercent}</td>
                          <td className="px-4 py-3 text-right font-mono text-secondary">{team.stats.gamesBehind}</td>
                          <td className="px-4 py-3 text-right font-mono">
                            <span className={cn(
                              "px-1.5 py-0.5 rounded text-[10px]",
                              team.stats.streak.startsWith('W') ? "bg-green-500/10 text-green-500" : "bg-red-500/10 text-red-500"
                            )}>
                              {team.stats.streak}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-mono text-secondary">{team.stats.l10}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
});

const AskAIView = React.memo(function AskAIView({ league, onAddBet }: { league: League, onAddBet: (bet: string) => void }) {
  const [query, setQuery] = useState('');
  const [response, setResponse] = useState('');
  const [loading, setLoading] = useState(false);

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setLoading(true);
    setResponse('');
    try {
      const result = await askAILogic(query, league);
      setResponse(result);
    } catch (error) {
      setResponse('Failed to get an answer. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto h-full flex flex-col">
      <div className="mb-6">
        <div className="flex items-center gap-3 mb-2">
          <MessageSquare className="w-8 h-8 text-[var(--color-accent)]" />
          <h2 className="text-3xl font-bold tracking-tight">Ask AI</h2>
        </div>
        <p className="text-secondary">Ask any question about American sports. Get statistical, data-driven answers.</p>
      </div>

      <div className="flex-1 overflow-y-auto mb-6 bg-surface-1 border border-surface-4 rounded-xl p-6 relative">
        {loading ? (
          <div className="absolute inset-0 flex items-center justify-center bg-surface-1/80 z-10">
            <Loader2 className="w-8 h-8 animate-spin text-[var(--color-accent)]" />
          </div>
        ) : null}
        
        {response ? (
          <div className="markdown-body text-sm">
            <MarkdownWithBets content={response} onAddBet={onAddBet} />
          </div>
        ) : !loading ? (
          <div className="h-full flex flex-col items-center justify-center text-tertiary space-y-4">
            <MessageSquare className="w-12 h-12 opacity-20" />
            <p>What do you want to know?</p>
            <div className="flex flex-wrap gap-2 justify-center max-w-lg mt-4">
              <button onClick={() => setQuery("Who is favored to win the Super Bowl next year?")} className="text-xs bg-surface-2 hover:bg-surface-4 border border-surface-5 px-3 py-1.5 rounded-full transition-colors">Who is favored to win the Super Bowl next year?</button>
              <button onClick={() => setQuery("What are the historical trends for the Lakers when playing in Denver?")} className="text-xs bg-surface-2 hover:bg-surface-4 border border-surface-5 px-3 py-1.5 rounded-full transition-colors">What are the historical trends for the Lakers when playing in Denver?</button>
              <button onClick={() => setQuery("How does weather affect NFL totals?")} className="text-xs bg-surface-2 hover:bg-surface-4 border border-surface-5 px-3 py-1.5 rounded-full transition-colors">How does weather affect NFL totals?</button>
            </div>
          </div>
        ) : null}
      </div>

      <form onSubmit={handleAsk} className="flex gap-2">
        <input 
          type="text" 
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ask about matchups, stats, history, or betting trends..."
          className="flex-1 bg-surface-2 border border-surface-5 rounded-lg px-4 py-3 text-primary focus:outline-none focus:border-[var(--color-accent)] transition-colors font-sans"
          disabled={loading}
        />
        <button 
          type="submit"
          disabled={!query.trim() || loading}
          className="bg-[var(--color-accent)] hover:bg-[var(--color-accent-dark)] text-black px-6 py-3 rounded-lg transition-colors disabled:opacity-50 font-bold flex items-center gap-2"
        >
          {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Ask'}
        </button>
      </form>
    </div>
  );
});

const BetSlipView = React.memo(function BetSlipView({ bets, setBets }: { bets: string[], setBets: React.Dispatch<React.SetStateAction<string[]>> }) {
  const [newBet, setNewBet] = useState('');
  const [wager, setWager] = useState('10');
  const [bankroll, setBankroll] = useState(() => {
    return localStorage.getItem('betEdge_bankroll') || '1000';
  });
  const [placedBets, setPlacedBets] = useState<any[]>(() => {
    const saved = localStorage.getItem('betEdge_placedBets');
    return saved ? JSON.parse(saved) : [];
  });
  const [analysis, setAnalysis] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useEffect(() => {
    localStorage.setItem('betEdge_bankroll', bankroll);
  }, [bankroll]);

  useEffect(() => {
    localStorage.setItem('betEdge_placedBets', JSON.stringify(placedBets));
  }, [placedBets]);

  const handleAddBet = React.useCallback((e: React.FormEvent) => {
    e.preventDefault();
    const trimmedBet = newBet.trim();
    if (!trimmedBet) return;
    
    setBets(prev => {
      if (!prev.includes(trimmedBet)) {
        return [...prev, trimmedBet];
      }
      return prev;
    });
    setNewBet('');
    setError(null);
  }, [newBet, setBets]);

  const handleRemoveBet = React.useCallback((index: number) => {
    setBets(prev => prev.filter((_, i) => i !== index));
    setError(null);
  }, [setBets]);

  const [confirmClear, setConfirmClear] = useState(false);

  const handleClearSlip = React.useCallback(() => {
    setBets([]);
    setError(null);
    setAnalysis('');
    setConfirmClear(false);
  }, [setBets]);

  const handleDeleteHistoryBet = React.useCallback((id: number) => {
    setDeletingId(id);
  }, []);

  const confirmDeleteHistoryBet = React.useCallback((id: number) => {
    setPlacedBets(prev => prev.filter(bet => bet.id !== id));
    setDeletingId(null);
  }, []);

  const getOddsFromBet = React.useCallback((bet: string) => {
    const parenMatch = bet.match(/\(([+-]\d{3,})\)/);
    if (parenMatch) return parenMatch[1];
    
    const endMatch = bet.match(/([+-]\d{3,})$/);
    if (endMatch) return endMatch[1];
    
    const anyMatch = bet.match(/([+-]\d{3,})/);
    if (anyMatch) return anyMatch[1];
    
    return '-110';
  }, []);

  const parlayStats = React.useMemo(() => {
    if (bets.length === 0) return { odds: '+0', payout: '0.00' };

    let totalDecimal = 1;

    bets.forEach(bet => {
      const oddsStr = getOddsFromBet(bet);
      let odds = parseInt(oddsStr, 10);
      
      let decimal = 1;
      if (odds > 0) {
        decimal = (odds / 100) + 1;
      } else if (odds < 0) {
        decimal = (100 / Math.abs(odds)) + 1;
      }
      totalDecimal *= decimal;
    });

    let americanOdds = 0;
    if (totalDecimal >= 2.0) {
      americanOdds = Math.round((totalDecimal - 1) * 100);
    } else {
      americanOdds = Math.round(-100 / (totalDecimal - 1));
    }

    const wagerAmount = parseFloat(wager) || 0;
    const payout = wagerAmount * totalDecimal;

    return {
      odds: americanOdds > 0 ? `+${americanOdds}` : `${americanOdds}`,
      payout: payout.toFixed(2)
    };
  }, [bets, wager, getOddsFromBet]);

  const handlePlaceBet = React.useCallback(() => {
    if (bets.length === 0) return;
    
    const wagerAmount = parseFloat(wager) || 0;
    const currentBankroll = parseFloat(bankroll) || 0;
    
    if (wagerAmount > currentBankroll) {
      setError("Insufficient bankroll! Please lower your wager or add funds.");
      return;
    }
    
    setBankroll((currentBankroll - wagerAmount).toString());
    
    const newPlacedBet = {
      id: Date.now(),
      date: new Date().toLocaleString(),
      type: bets.length > 1 ? 'Parlay' : 'Single',
      bets: [...bets],
      wager: wagerAmount,
      odds: parlayStats.odds,
      potentialPayout: parlayStats.payout,
      status: 'Pending'
    };
    
    setPlacedBets(prev => [newPlacedBet, ...prev]);
    setBets([]);
    setError(null);
    setAnalysis('');
  }, [bets, wager, bankroll, parlayStats, setBets]);

  const handleUpdateBetStatus = React.useCallback((id: number, newStatus: 'Won' | 'Lost' | 'Pending') => {
    setPlacedBets(prev => prev.map(bet => {
      if (bet.id === id) {
        let newBankroll = parseFloat(bankroll);
        // Revert previous status effect
        if (bet.status === 'Won') {
          newBankroll -= parseFloat(bet.potentialPayout);
        }
        
        // Apply new status effect
        if (newStatus === 'Won') {
          newBankroll += parseFloat(bet.potentialPayout);
        }
        setBankroll(newBankroll.toString());
        return { ...bet, status: newStatus };
      }
      return bet;
    }));
  }, [bankroll]);

  const handleAnalyzeBets = React.useCallback(async () => {
    if (bets.length === 0) return;
    setAnalyzing(true);
    setAnalysis('');
    setError(null);
    try {
      const result = await analyzeBetSlip(bets, parseFloat(bankroll));
      setAnalysis(result);
    } catch (err) {
      setAnalysis('Failed to analyze bets. Please try again.');
    } finally {
      setAnalyzing(false);
    }
  }, [bets, bankroll]);

  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-2">
            <Receipt className="w-8 h-8 text-[var(--color-accent)]" />
            <h2 className="text-3xl font-bold tracking-tight">My Bet Slip</h2>
          </div>
          <p className="text-secondary">Track your bets and manage your bankroll.</p>
        </div>

        <div className="flex flex-col sm:flex-row gap-4">
          <div className="bg-surface-2 border border-surface-5 rounded-lg p-3 flex items-center gap-3">
            <div className="bg-surface-4 p-2 rounded-md">
              <DollarSign className="w-5 h-5 text-[var(--color-accent)]" />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-tertiary mb-1">Wager Amount</label>
              <div className="flex items-center">
                <span className="text-secondary mr-1">$</span>
                <input 
                  type="number" 
                  value={wager}
                  onChange={(e) => setWager(e.target.value)}
                  className="bg-transparent border-none text-primary font-bold focus:outline-none w-24 font-mono"
                />
              </div>
            </div>
          </div>

          <div className="bg-surface-2 border border-surface-5 rounded-lg p-3 flex items-center gap-3">
            <div className="bg-surface-4 p-2 rounded-md">
              <DollarSign className="w-5 h-5 text-[var(--color-accent)]" />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-tertiary mb-1">Total Bankroll</label>
              <div className="flex items-center">
                <span className="text-secondary mr-1">$</span>
                <input 
                  type="number" 
                  value={bankroll}
                  onChange={(e) => setBankroll(e.target.value)}
                  className="bg-transparent border-none text-primary font-bold focus:outline-none w-24 font-mono"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="space-y-8">
        <div>
          <form onSubmit={handleAddBet} className="flex gap-2 mb-6">
            <input 
              type="text" 
              value={newBet}
              onChange={(e) => setNewBet(e.target.value)}
              placeholder="e.g., Lakers -5.5 (-110) or LeBron over 25.5 pts (-115)"
              className="flex-1 bg-surface-2 border border-surface-5 rounded-lg px-4 py-3 text-primary focus:outline-none focus:border-[var(--color-accent)] transition-colors font-sans"
            />
            <button 
              type="submit"
              disabled={!newBet.trim()}
              className="bg-surface-4 hover:bg-surface-5 border border-surface-7 text-primary px-4 py-3 rounded-lg transition-colors disabled:opacity-50 flex items-center gap-2"
            >
              <Plus className="w-5 h-5" />
            </button>
          </form>

          {error && (
            <motion.div 
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-6 bg-red-500/10 border border-red-500/20 text-red-500 px-4 py-3 rounded-lg flex items-center gap-2 text-sm font-bold"
            >
              <AlertCircle className="w-4 h-4" />
              {error}
            </motion.div>
          )}

          <div className="bg-surface-1 border border-surface-4 rounded-xl overflow-hidden shadow-2xl">
            <div className="p-4 border-b border-surface-4 bg-surface-2 flex justify-between items-center">
              <h3 className="font-semibold text-sm uppercase tracking-wider">Selected Bets ({bets.length})</h3>
              {bets.length > 0 && (
                <div className="flex items-center gap-2">
                  {confirmClear ? (
                    <motion.div 
                      initial={{ opacity: 0, x: 10 }}
                      animate={{ opacity: 1, x: 0 }}
                      className="flex items-center gap-2"
                    >
                      <span className="text-xs text-secondary">Are you sure?</span>
                      <button 
                        onClick={handleClearSlip}
                        className="text-xs text-primary bg-red-500 hover:bg-red-600 px-2 py-1 rounded transition-colors"
                      >
                        Yes
                      </button>
                      <button 
                        onClick={() => setConfirmClear(false)}
                        className="text-xs text-gray-300 bg-surface-5 hover:bg-surface-7 px-2 py-1 rounded transition-colors"
                      >
                        No
                      </button>
                    </motion.div>
                  ) : (
                    <button 
                      onClick={() => setConfirmClear(true)}
                      className="text-xs text-tertiary hover:text-red-400 transition-colors flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" /> Clear All
                    </button>
                  )}
                </div>
              )}
            </div>
            
            {bets.length === 0 ? (
              <div className="p-12 text-center text-tertiary flex flex-col items-center justify-center">
                <Receipt className="w-12 h-12 opacity-20 mb-4" />
                <p className="text-sm">Your bet slip is empty.</p>
                <p className="text-xs mt-1 opacity-60">Add bets from the matchups or Ask AI.</p>
              </div>
            ) : (
              <>
                <div className="bg-surface-2 p-4 border-b border-surface-4">
                   <div className="flex justify-between items-center">
                      <span className="text-sm font-bold text-primary">{bets.length > 1 ? `${bets.length}-Leg Parlay` : 'Single Bet'}</span>
                      <span className="text-sm font-mono font-bold text-[var(--color-accent)]">{parlayStats.odds}</span>
                   </div>
                </div>
                <ul className="divide-y divide-[#1a1a1a] bg-surface-1 text-primary overflow-hidden">
                  <AnimatePresence initial={false}>
                    {bets.map((bet, index) => {
                      const odds = getOddsFromBet(bet);
                      const betName = bet.replace(`(${odds})`, '').replace(odds, '').trim();

                      return (
                        <motion.li 
                          key={bet}
                          initial={{ opacity: 0, height: 0, scale: 0.95 }}
                          animate={{ opacity: 1, height: 'auto', scale: 1 }}
                          exit={{ opacity: 0, height: 0, scale: 0.95 }}
                          transition={{ duration: 0.2 }}
                          className="group relative border-l-4 border-transparent hover:border-[var(--color-accent)] bg-surface-1 hover:bg-surface-2 transition-all overflow-hidden"
                        >
                          <div className="p-4 flex justify-between items-center">
                            <div className="flex flex-col pr-12">
                              <span className="text-sm font-bold text-gray-200 leading-tight">{betName}</span>
                              <div className="flex items-center gap-2 mt-1.5">
                                {bet.includes('🟢') && <span className="text-[10px] font-mono text-green-400 bg-green-400/10 px-1.5 py-0.5 rounded flex items-center gap-1"><CheckCircle2 className="w-3 h-3"/> Low Risk</span>}
                                {bet.includes('🟡') && <span className="text-[10px] font-mono text-yellow-400 bg-yellow-400/10 px-1.5 py-0.5 rounded flex items-center gap-1"><AlertCircle className="w-3 h-3"/> Medium Risk</span>}
                                {bet.includes('🔴') && <span className="text-[10px] font-mono text-red-400 bg-red-400/10 px-1.5 py-0.5 rounded flex items-center gap-1"><AlertCircle className="w-3 h-3"/> High Risk</span>}
                              </div>
                            </div>
                            <div className="flex flex-col items-end justify-center">
                              <span className="text-sm font-mono font-bold text-primary bg-surface-4 px-2 py-1 rounded">{odds}</span>
                            </div>
                          </div>
                          <button 
                            onClick={() => handleRemoveBet(index)}
                            className="absolute top-1/2 -translate-y-1/2 right-4 text-tertiary hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all p-1.5 rounded-full bg-surface-4 hover:bg-surface-6 shadow-lg"
                            title="Remove Bet"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </motion.li>
                      );
                    })}
                  </AnimatePresence>
                </ul>
              </>
            )}
            
            {bets.length > 0 && (
              <div className="p-6 border-t border-surface-4 bg-surface-2">
                <div className="flex justify-between items-center mb-6 p-4 bg-surface-1 rounded-xl border border-surface-5 shadow-inner">
                  <div>
                    <div className="text-xs text-tertiary font-mono uppercase tracking-wider mb-1">Total Wager</div>
                    <div className="text-2xl font-bold text-primary font-mono">${parseFloat(wager).toFixed(2)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-tertiary font-mono uppercase tracking-wider mb-1">Potential Payout</div>
                    <div className="text-2xl font-bold text-[var(--color-accent)] font-mono">${parlayStats.payout}</div>
                  </div>
                </div>
                <div className="flex gap-3">
                  <button 
                    onClick={handleAnalyzeBets}
                    disabled={analyzing}
                    className="flex-1 bg-surface-4 hover:bg-surface-5 border border-surface-7 text-primary font-bold px-4 py-4 rounded-xl transition-colors flex items-center justify-center gap-2 text-lg disabled:opacity-50"
                  >
                    {analyzing ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Analyzing...
                      </>
                    ) : (
                      <>
                        <Activity className="w-5 h-5" />
                        Analyze Bets
                      </>
                    )}
                  </button>
                  <button 
                    onClick={handlePlaceBet}
                    className="flex-1 bg-[var(--color-accent)] hover:bg-[var(--color-accent-dark)] text-black font-bold px-4 py-4 rounded-xl transition-all hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-2 text-lg shadow-lg"
                    style={{ boxShadow: '0 0 20px var(--color-accent)' }}
                  >
                    Place Bet
                  </button>
                </div>
              </div>
            )}
          </div>
          
          {analysis && (
            <div className="mt-6 bg-surface-1 border border-surface-4 rounded-xl p-6 animate-in fade-in slide-in-from-bottom-4 duration-500 relative overflow-hidden">
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-[var(--color-accent)] to-transparent opacity-50" />
              <div className="flex items-center gap-3 mb-6 border-b border-surface-4 pb-4">
                <Activity className="w-6 h-6 text-[var(--color-accent)]" />
                <h3 className="text-xl font-semibold uppercase tracking-wider">Bet Slip Analysis</h3>
              </div>
              <div className="markdown-body text-sm">
                <Markdown>{analysis}</Markdown>
              </div>
            </div>
          )}
          
          {placedBets.length > 0 && (
            <div className="mt-8 bg-surface-1 border border-surface-4 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-surface-4 bg-surface-2 flex justify-between items-center">
                <h3 className="font-semibold text-sm uppercase tracking-wider">Bet History ({placedBets.length})</h3>
              </div>
              <ul className="divide-y divide-[#1a1a1a]">
                <AnimatePresence initial={false}>
                  {placedBets.map((placedBet: any) => (
                    <motion.li 
                      key={placedBet.id} 
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      className="flex flex-col gap-3 hover:bg-surface-2 transition-colors group relative overflow-hidden"
                    >
                      <div className="p-5">
                        <div className="flex justify-between items-center mb-3">
                          <span className="text-xs text-tertiary font-mono">{placedBet.date}</span>
                          <div className="flex gap-2 items-center">
                            {placedBet.status === 'Pending' ? (
                              <>
                                <button onClick={() => handleUpdateBetStatus(placedBet.id, 'Won')} className="text-xs font-bold px-3 py-1 rounded bg-green-500/10 text-green-500 hover:bg-green-500/20 transition-colors border border-green-500/20">Mark Won</button>
                                <button onClick={() => handleUpdateBetStatus(placedBet.id, 'Lost')} className="text-xs font-bold px-3 py-1 rounded bg-red-500/10 text-red-500 hover:bg-red-500/20 transition-colors border border-red-500/20">Mark Lost</button>
                              </>
                            ) : (
                              <span className={cn(
                                "text-xs font-bold px-3 py-1 rounded uppercase tracking-wider border",
                                placedBet.status === 'Won' ? "bg-green-500/20 text-green-500 border-green-500/20" : "bg-red-500/20 text-red-500 border-red-500/20"
                              )}>
                                {placedBet.status}
                              </span>
                            )}
                            
                            {deletingId === placedBet.id ? (
                              <div className="flex items-center gap-1 ml-2 bg-red-500/10 rounded px-2 py-1 border border-red-500/20">
                                <span className="text-[10px] text-red-400 font-bold uppercase">Sure?</span>
                                <button onClick={() => confirmDeleteHistoryBet(placedBet.id)} className="text-xs text-primary bg-red-500 hover:bg-red-600 px-2 py-0.5 rounded transition-colors">Yes</button>
                                <button onClick={() => setDeletingId(null)} className="text-xs text-secondary hover:text-primary px-2 py-0.5 transition-colors">No</button>
                              </div>
                            ) : (
                              <button 
                                onClick={() => handleDeleteHistoryBet(placedBet.id)}
                                className="text-tertiary hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all p-1 ml-2"
                                title="Delete from history"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                        
                        <div className="flex justify-between items-center mb-3">
                          <span className="font-bold text-base text-primary">{placedBet.type}</span>
                          <span className="font-mono text-sm text-[var(--color-accent)]">{placedBet.odds}</span>
                        </div>
                        
                        <div className="bg-surface-4 rounded-lg p-3 space-y-2 border border-surface-5">
                          {placedBet.bets.map((b: string, i: number) => {
                            const odds = getOddsFromBet(b);
                            const betName = b.replace(`(${odds})`, '').replace(odds, '').trim();
                            return (
                              <div key={i} className="flex justify-between items-center text-sm">
                                <span className="text-gray-300 truncate pr-4">• {betName}</span>
                                <span className="text-tertiary font-mono text-xs">{odds}</span>
                              </div>
                            );
                          })}
                        </div>
                        
                        <div className="flex justify-between items-center mt-4 pt-3 border-t border-surface-4">
                          <div className="flex flex-col">
                            <span className="text-[10px] text-tertiary font-mono uppercase tracking-wider">Wager</span>
                            <span className="text-sm font-bold text-primary font-mono">${placedBet.wager.toFixed(2)}</span>
                          </div>
                          <div className="flex flex-col items-end">
                            <span className="text-[10px] text-tertiary font-mono uppercase tracking-wider">Payout</span>
                            <span className="text-sm font-bold text-[var(--color-accent)] font-mono">${placedBet.potentialPayout}</span>
                          </div>
                        </div>
                      </div>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
});
