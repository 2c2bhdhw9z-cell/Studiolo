// Built-in world cities with their IANA time zones and coordinates (for the sunlit arc),
// plus time-zone helpers built on Intl. Pure module: no DOM.
const RAW = `Florence|Italy|Europe/Rome|43.77|11.25
Rome|Italy|Europe/Rome|41.90|12.50
Venice|Italy|Europe/Rome|45.44|12.33
Milan|Italy|Europe/Rome|45.46|9.19
Naples|Italy|Europe/Rome|40.85|14.27
London|United Kingdom|Europe/London|51.51|-0.13
Edinburgh|United Kingdom|Europe/London|55.95|-3.19
Dublin|Ireland|Europe/Dublin|53.35|-6.26
Lisbon|Portugal|Europe/Lisbon|38.72|-9.14
Madrid|Spain|Europe/Madrid|40.42|-3.70
Barcelona|Spain|Europe/Madrid|41.39|2.17
Paris|France|Europe/Paris|48.86|2.35
Brussels|Belgium|Europe/Brussels|50.85|4.35
Amsterdam|Netherlands|Europe/Amsterdam|52.37|4.90
Berlin|Germany|Europe/Berlin|52.52|13.40
Munich|Germany|Europe/Berlin|48.14|11.58
Zurich|Switzerland|Europe/Zurich|47.38|8.54
Vienna|Austria|Europe/Vienna|48.21|16.37
Prague|Czechia|Europe/Prague|50.08|14.44
Warsaw|Poland|Europe/Warsaw|52.23|21.01
Budapest|Hungary|Europe/Budapest|47.50|19.04
Copenhagen|Denmark|Europe/Copenhagen|55.68|12.57
Stockholm|Sweden|Europe/Stockholm|59.33|18.07
Oslo|Norway|Europe/Oslo|59.91|10.75
Helsinki|Finland|Europe/Helsinki|60.17|24.94
Reykjavík|Iceland|Atlantic/Reykjavik|64.15|-21.94
Athens|Greece|Europe/Athens|37.98|23.73
Istanbul|Türkiye|Europe/Istanbul|41.01|28.98
Kyiv|Ukraine|Europe/Kyiv|50.45|30.52
Moscow|Russia|Europe/Moscow|55.76|37.62
Cairo|Egypt|Africa/Cairo|30.04|31.24
Casablanca|Morocco|Africa/Casablanca|33.57|-7.59
Lagos|Nigeria|Africa/Lagos|6.52|3.38
Accra|Ghana|Africa/Accra|5.60|-0.19
Addis Ababa|Ethiopia|Africa/Addis_Ababa|9.03|38.74
Nairobi|Kenya|Africa/Nairobi|-1.29|36.82
Johannesburg|South Africa|Africa/Johannesburg|-26.20|28.05
Cape Town|South Africa|Africa/Johannesburg|-33.92|18.42
Jerusalem|Israel|Asia/Jerusalem|31.77|35.21
Riyadh|Saudi Arabia|Asia/Riyadh|24.71|46.68
Tehran|Iran|Asia/Tehran|35.69|51.39
Dubai|United Arab Emirates|Asia/Dubai|25.20|55.27
Karachi|Pakistan|Asia/Karachi|24.86|67.01
Mumbai|India|Asia/Kolkata|19.08|72.88
Delhi|India|Asia/Kolkata|28.61|77.21
Kolkata|India|Asia/Kolkata|22.57|88.36
Kathmandu|Nepal|Asia/Kathmandu|27.72|85.32
Dhaka|Bangladesh|Asia/Dhaka|23.81|90.41
Bangkok|Thailand|Asia/Bangkok|13.76|100.50
Jakarta|Indonesia|Asia/Jakarta|-6.21|106.85
Singapore|Singapore|Asia/Singapore|1.35|103.82
Kuala Lumpur|Malaysia|Asia/Kuala_Lumpur|3.14|101.69
Hong Kong|China|Asia/Hong_Kong|22.32|114.17
Shanghai|China|Asia/Shanghai|31.23|121.47
Beijing|China|Asia/Shanghai|39.90|116.40
Taipei|Taiwan|Asia/Taipei|25.03|121.57
Manila|Philippines|Asia/Manila|14.60|120.98
Seoul|South Korea|Asia/Seoul|37.57|126.98
Tokyo|Japan|Asia/Tokyo|35.68|139.69
Perth|Australia|Australia/Perth|-31.95|115.86
Adelaide|Australia|Australia/Adelaide|-34.93|138.60
Brisbane|Australia|Australia/Brisbane|-27.47|153.03
Sydney|Australia|Australia/Sydney|-33.87|151.21
Melbourne|Australia|Australia/Melbourne|-37.81|144.96
Auckland|New Zealand|Pacific/Auckland|-36.85|174.76
Honolulu|United States|Pacific/Honolulu|21.31|-157.86
Anchorage|United States|America/Anchorage|61.22|-149.90
Vancouver|Canada|America/Vancouver|49.28|-123.12
San Francisco|United States|America/Los_Angeles|37.77|-122.42
Los Angeles|United States|America/Los_Angeles|34.05|-118.24
Phoenix|United States|America/Phoenix|33.45|-112.07
Denver|United States|America/Denver|39.74|-104.99
Mexico City|Mexico|America/Mexico_City|19.43|-99.13
Chicago|United States|America/Chicago|41.88|-87.63
Toronto|Canada|America/Toronto|43.65|-79.38
New York|United States|America/New_York|40.71|-74.01
Washington|United States|America/New_York|38.91|-77.04
Havana|Cuba|America/Havana|23.11|-82.37
Bogotá|Colombia|America/Bogota|4.71|-74.07
Lima|Peru|America/Lima|-12.05|-77.04
Santiago|Chile|America/Santiago|-33.45|-70.67
Buenos Aires|Argentina|America/Argentina/Buenos_Aires|-34.60|-58.38
São Paulo|Brazil|America/Sao_Paulo|-23.55|-46.63
Rio de Janeiro|Brazil|America/Sao_Paulo|-22.91|-43.17
Halifax|Canada|America/Halifax|44.65|-63.57
St. John's|Canada|America/St_Johns|47.56|-52.71`;

export const fold = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const slug = (s) => fold(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export const CITIES = RAW.split('\n').map((line) => {
  const [name, country, zone, lat, lon] = line.split('|');
  return { id: slug(name), name, country, zone, lat: Number(lat), lon: Number(lon) };
});
const BY_ID = new Map(CITIES.map((c) => [c.id, c]));

export const cityById = (id) => BY_ID.get(id) || null;
export const localZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

// Cities whose name or country contains the query (accents and case ignored); names that start with it first.
export function searchCities(query) {
  const q = fold(query).trim();
  if (!q) return CITIES.slice();
  const hits = CITIES.filter((c) => fold(c.name).includes(q) || fold(c.country).includes(q));
  return hits.sort((a, b) => Number(fold(b.name).startsWith(q)) - Number(fold(a.name).startsWith(q)) || a.name.localeCompare(b.name));
}

const partFmt = new Map();
function partsIn(zone, date) {
  let f = partFmt.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
    partFmt.set(zone, f);
  }
  const o = {};
  for (const p of f.formatToParts(date)) if (p.type !== 'literal') o[p.type] = Number(p.value);
  if (o.hour === 24) o.hour = 0;
  return o;
}

// Minutes the zone is ahead of UTC at that instant (Rome in winter: 60, Kolkata: 330).
export function zoneOffsetMinutes(zone, date = new Date()) {
  const p = partsIn(zone, date);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

// Wall-clock hours (0..24, fractional) in a zone at an instant.
export function hoursIn(zone, date = new Date()) {
  const p = partsIn(zone, date);
  return p.hour + p.minute / 60 + p.second / 3600;
}

// "3 h ahead", "5 h 30 min behind", "Same time as here". `minutes` = city offset minus local offset.
export function formatDiff(minutes) {
  if (!minutes) return 'Same time as here';
  const a = Math.abs(minutes);
  const h = Math.floor(a / 60);
  const m = a % 60;
  const text = [h ? `${h} h` : '', m ? `${m} min` : ''].filter(Boolean).join(' ');
  return `${text} ${minutes > 0 ? 'ahead' : 'behind'}`;
}

// "Today", "Tomorrow" or "Yesterday": the zone's calendar date compared with the person's local date.
export function dayLabel(zone, now = new Date()) {
  const p = partsIn(zone, now);
  const there = Date.UTC(p.year, p.month - 1, p.day);
  const here = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const d = Math.round((there - here) / 86400000);
  return d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : d === -1 ? 'Yesterday' : d > 0 ? `In ${d} days` : `${-d} days ago`;
}

const timeFmt = new Map();
// Time of day in a zone: "14:05" (24 h) or "2:05 PM"; with seconds when asked.
export function timeIn(zone, date, h24 = true, seconds = false) {
  const key = `${zone}|${h24}|${seconds}`;
  let f = timeFmt.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(h24 ? 'en-GB' : 'en-US', { timeZone: zone, hour: h24 ? '2-digit' : 'numeric', minute: '2-digit', second: seconds ? '2-digit' : undefined, hourCycle: h24 ? 'h23' : 'h12' });
    timeFmt.set(key, f);
  }
  return f.format(date);
}

export function dateIn(zone, date) {
  return new Intl.DateTimeFormat(undefined, { timeZone: zone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

// The built-in city for the person's own zone, if there is one.
export function cityForZone(zone) {
  return CITIES.find((c) => c.zone === zone) || null;
}
