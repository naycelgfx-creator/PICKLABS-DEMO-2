import { useEffect, useState } from 'react';

/*
 * Game-time weather for outdoor games: ESPN's game feed gives the stadium and city, Open-Meteo (free, no key,
 * open-meteo.com, CC BY 4.0) gives the forecast for the kickoff hour. Domes say so; retractable roofs say the roof
 * may be closed. Nothing is filled in: past the 16-day forecast window, or if the city can't be found, it says so.
 */
/* eslint-disable @typescript-eslint/no-explicit-any -- ESPN and Open-Meteo JSON read with fallbacks */
const DOME = /allegiant|caesars superdome|ford field|u\.?s\.? bank stadium|sofi stadium|tropicana field|carrier dome|jma wireless dome/i;
const ROOF = /at&t stadium|lucas oil|mercedes-benz stadium|nrg stadium|state farm stadium|chase field|daikin park|minute maid|loandepot|american family field|t-mobile park|rogers centre|globe life field/i;
const STATES: Record<string, string> = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming',
    ON: 'Ontario', QC: 'Quebec', BC: 'British Columbia', AB: 'Alberta' };
export const WMO: Record<number, string> = { 0: 'Clear', 1: 'Mostly clear', 2: 'Partly cloudy', 3: 'Cloudy', 45: 'Fog', 48: 'Freezing fog', 51: 'Light drizzle', 53: 'Drizzle', 55: 'Heavy drizzle', 56: 'Freezing drizzle', 57: 'Freezing drizzle',
    61: 'Light rain', 63: 'Rain', 65: 'Heavy rain', 66: 'Freezing rain', 67: 'Freezing rain', 71: 'Light snow', 73: 'Snow', 75: 'Heavy snow', 77: 'Snow grains', 80: 'Rain showers', 81: 'Rain showers', 82: 'Heavy showers',
    85: 'Snow showers', 86: 'Heavy snow showers', 95: 'Thunderstorms', 96: 'Thunderstorms, hail', 99: 'Thunderstorms, hail' };
const DIRS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const compass = (deg: number) => DIRS[Math.round(((deg % 360) + 360) % 360 / 22.5) % 16];

export interface Venue { name: string; city: string; state?: string; country?: string; date: string }
export async function gameWeather(v: Venue) {
    const kick = new Date(v.date);
    const days = (kick.getTime() - Date.now()) / 864e5;
    if (days > 15.5) return { kind: 'far' as const };
    if (days < -60) return { kind: 'old' as const };
    const g = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(v.city)}&count=10&language=en&format=json`).then((r) => { if (!r.ok) throw new Error(`Open-Meteo answered ${r.status}`); return r.json(); });
    const want = v.state ? STATES[v.state.toUpperCase()] ?? v.state : '';
    const res: any[] = g.results ?? [];
    const place = (want && res.find((x) => x.admin1 === want)) || (v.country && res.find((x) => new RegExp(v.country!, 'i').test(x.country ?? ''))) || (!want ? res[0] : null);
    if (!place) return { kind: 'noplace' as const };
    const day = kick.toISOString().slice(0, 10);
    const q = new URLSearchParams({ latitude: String(place.latitude), longitude: String(place.longitude), hourly: 'temperature_2m,apparent_temperature,precipitation_probability,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m',
        temperature_unit: 'fahrenheit', wind_speed_unit: 'mph', timezone: 'UTC', start_date: day, end_date: day });
    const f = await fetch(`https://api.open-meteo.com/v1/forecast?${q}`).then((r) => { if (!r.ok) throw new Error(`Open-Meteo answered ${r.status}`); return r.json(); });
    const h = f.hourly ?? {}, i = (h.time ?? []).indexOf(`${day}T${String(kick.getUTCHours()).padStart(2, '0')}:00`);
    if (i < 0 || h.temperature_2m?.[i] == null) return { kind: 'none' as const };
    return { kind: 'ok' as const, place: `${place.name}${place.admin1 ? `, ${place.admin1}` : ''}`, t: h.temperature_2m[i], feels: h.apparent_temperature?.[i], rain: h.precipitation_probability?.[i],
        code: h.weather_code?.[i], wind: h.wind_speed_10m?.[i], gust: h.wind_gusts_10m?.[i], dir: h.wind_direction_10m?.[i] };
}

export function WeatherView({ venue, loading, err }: { venue: Venue | null; loading: boolean; err?: string }) {
    const [w, setW] = useState<{ data?: Awaited<ReturnType<typeof gameWeather>>; err?: string }>({});
    useEffect(() => { let live = true; setW({}); if (venue) gameWeather(venue).then((data) => live && setW({ data })).catch((e) => live && setW({ err: (e as Error).message })); return () => { live = false; }; }, [venue?.name, venue?.date]);
    if (err) return <div className="pro-empty">Couldn't load the game: {err}</div>;
    if (loading) return <div className="pro-empty" role="status"><span className="pro-spin" />Loading the game…</div>;
    if (!venue) return <div className="pro-empty">ESPN doesn't list a stadium for this game yet.</div>;
    const head = <div className="ptl__head ptl__head--wrap"><h3>Game weather</h3><small>{venue.name}{venue.city ? ` · ${venue.city}${venue.state ? `, ${venue.state}` : ''}` : ''}</small></div>;
    if (DOME.test(venue.name)) return <>{head}<p className="ptl-wx__roof">Indoor stadium — the weather won't reach the field.</p></>;
    const roof = ROOF.test(venue.name);
    if (w.err) return <>{head}<div className="pro-empty">Couldn't load the forecast: {w.err}</div></>;
    if (!w.data) return <>{head}<div className="pro-empty" role="status"><span className="pro-spin" />Loading the forecast…</div></>;
    const d = w.data;
    if (d.kind === 'far') return <>{head}<div className="pro-empty">The forecast opens about 16 days before the game.</div></>;
    if (d.kind === 'old' || d.kind === 'none') return <>{head}<div className="pro-empty">No forecast for this game's hour.</div></>;
    if (d.kind === 'noplace') return <>{head}<div className="pro-empty">Couldn't find {venue.city} on the weather map.</div></>;
    const kick = new Date(venue.date);
    return (
        <div className="ptl-wx">
            {head}
            {roof && <p className="ptl-wx__roof">Retractable roof — it may be closed, which keeps the weather out.</p>}
            <div className="ptl-wx__now">
                <div className="ptl-wx__temp"><b>{Math.round(d.t)}°</b><span><span>{WMO[d.code] ?? 'Forecast'}</span><small>Feels {d.feels == null ? '—' : `${Math.round(d.feels)}°`}</small></span></div>
                <div className="ptl-wx__wind" aria-label={`Wind ${Math.round(d.wind)} miles per hour from the ${compass(d.dir)}, gusts ${Math.round(d.gust)}`}>
                    <svg viewBox="0 0 48 48" width="52" height="52" aria-hidden="true"><circle cx="24" cy="24" r="21" fill="none" stroke="#2a3036" strokeWidth="2" />
                        <text x="24" y="9" textAnchor="middle" fontSize="7" fill="#9aa3ab">N</text>
                        <g transform={`rotate(${(d.dir + 180) % 360} 24 24)`}><path d="M24 10 L29 22 L24 19 L19 22 Z" fill="#a3fe00" /><line x1="24" y1="19" x2="24" y2="36" stroke="#a3fe00" strokeWidth="2.4" strokeLinecap="round" /></g></svg>
                    <span><b>{Math.round(d.wind)}</b> mph<small>from {compass(d.dir)} · gusts {Math.round(d.gust)}</small></span>
                </div>
            </div>
            <div className="ptl-kpis">
                <div><small>Chance of rain or snow</small><b>{d.rain == null ? '—' : `${d.rain}%`}</b><em>at kickoff hour</em></div>
                <div><small>Kickoff</small><b>{kick.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</b><em>{kick.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}</em></div>
            </div>
            <p className="pro-note">Forecast for {d.place} at the kickoff hour from Open-Meteo (open-meteo.com, CC BY 4.0); stadium from ESPN's game feed. Wind is measured 10 m above ground, and the arrow points where it blows. Forecasts change; check again close to the game.</p>
        </div>
    );
}
