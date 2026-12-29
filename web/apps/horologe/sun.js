// Sunrise and sunset from the sunrise equation (NOAA-style approximations; within about 2 minutes
// away from the poles). Pure module.
const RAD = Math.PI / 180;
const J2000 = 2451545.0;
const toJulian = (ms) => ms / 86400000 + 2440587.5;
const fromJulian = (j) => new Date(Math.round((j - 2440587.5) * 86400000));

// `ymd` is the city's calendar date { year, month (1-12), day }; lon is east-positive.
// Returns { rise, set, noon } as Dates, or rise/set null with polar 'day' | 'night'.
export function sunTimes(ymd, lat, lon) {
  const jdNoonUtc = toJulian(Date.UTC(ymd.year, ymd.month - 1, ymd.day, 12));
  const n = Math.round(jdNoonUtc - J2000 + 0.0008);
  const jStar = n - lon / 360;
  const M = (357.5291 + 0.98560028 * jStar) % 360;
  const C = 1.9148 * Math.sin(M * RAD) + 0.02 * Math.sin(2 * M * RAD) + 0.0003 * Math.sin(3 * M * RAD);
  const lambda = (M + C + 180 + 102.9372) % 360;
  const transit = J2000 + jStar + 0.0053 * Math.sin(M * RAD) - 0.0069 * Math.sin(2 * lambda * RAD);
  const sinDec = Math.sin(lambda * RAD) * Math.sin(23.4397 * RAD);
  const cosDec = Math.cos(Math.asin(sinDec));
  const cosW = (Math.sin(-0.833 * RAD) - Math.sin(lat * RAD) * sinDec) / (Math.cos(lat * RAD) * cosDec);
  const noon = fromJulian(transit);
  if (cosW > 1) return { rise: null, set: null, noon, polar: 'night' };
  if (cosW < -1) return { rise: null, set: null, noon, polar: 'day' };
  const w = Math.acos(cosW) / RAD;
  return { rise: fromJulian(transit - w / 360), set: fromJulian(transit + w / 360), noon, polar: null };
}
