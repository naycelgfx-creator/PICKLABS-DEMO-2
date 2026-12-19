// Serve through a trusted same-origin reverse proxy to the loopback service.
export interface ResearchResult {
  stale: boolean;
  answer: string;
  source: string | null;
  fetched_at: string | null;
}
export interface Scoreboard {
  stale?: boolean;
  source: string;
  league: string;
  fetched_at: string;
  events: Array<{ id: string; name: string | null; date: string | null; status: string | null; competitions: unknown[] }>;
}
async function request<T>(path: string, init: RequestInit = {}, timeout = 25000): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch('/local-research' + path, {...init, signal: controller.signal, headers: {'Accept':'application/json', ...init.headers}});
    if (!response.ok) throw new Error('Local research service unavailable (' + response.status + ')');
    if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('Local research proxy is not configured');
    return await response.json() as T;
  } finally { clearTimeout(timer); }
}
export interface SoccerPlayer { id:string; name:string; club:string|null; country:string|null; position:string|null; portrait:string|null; source:string }
export const localResearch = {
  context: (league:string,event:string,coords:number[]) => request<{markets:Array<{book:string;home:string|null;away:string|null;draw:string|null;line:string|null;total:number|null}>;start:string;venue:string|null;indoor:boolean;reports:string[];starters:string[];weather:number[]|null}>('/context/'+encodeURIComponent(league)+'/'+encodeURIComponent(event)+(coords.length?'?lat='+coords[0]+'&lon='+coords[1]:'')),
  soccerPlayers: (query:string) => request<{players:SoccerPlayer[]; historical:boolean}>('/soccer/players?q=' + encodeURIComponent(query)),
  leagues: () => request<{leagues:string[]}>('/leagues'),
  scores: (league:string, date?:string) => request<Scoreboard>('/scores/' + encodeURIComponent(league) + (date ? '?date=' + encodeURIComponent(date) : '')),
  analyze: (league:string, question:string, date?:string) => request<ResearchResult>('/research', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({league,question,date})}, 150000)
};
