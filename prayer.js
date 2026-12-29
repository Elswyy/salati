// Prayer time calculation (no dependencies).
// Standard solar position model used by PrayTimes/Adhan; parameters follow the
// Egyptian General Authority of Survey (Fajr 19.5°, Isha 17.5°, standard Asr).

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;

function julianDay(y, m, d) {
    if (m <= 2) { y -= 1; m += 12; }
    const a = Math.floor(y / 100);
    const b = 2 - a + Math.floor(a / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + b - 1524.5;
}

function sunPosition(jd) {
    const d = jd - 2451545.0;
    const g = (357.529 + 0.98560028 * d) % 360;
    const q = (280.459 + 0.98564736 * d) % 360;
    const l = (q + 1.915 * Math.sin(g * D2R) + 0.020 * Math.sin(2 * g * D2R)) % 360;
    const e = 23.439 - 0.00000036 * d;
    const ra = Math.atan2(Math.cos(e * D2R) * Math.sin(l * D2R), Math.cos(l * D2R)) * R2D / 15;
    const dec = Math.asin(Math.sin(e * D2R) * Math.sin(l * D2R)) * R2D;
    let eqt = q / 15 - ((ra + 24) % 24);
    if (eqt > 12) eqt -= 24;
    if (eqt < -12) eqt += 24;
    return { dec, eqt };
}

// Hours (UTC) of a solar angle below the horizon, on the given day.
function angleTime(angle, lat, jd, beforeNoon) {
    const { dec } = sunPosition(jd);
    const cosT = (-Math.sin(angle * D2R) - Math.sin(dec * D2R) * Math.sin(lat * D2R)) /
        (Math.cos(dec * D2R) * Math.cos(lat * D2R));
    const t = Math.acos(Math.min(1, Math.max(-1, cosT))) * R2D / 15;
    return { t, dec };
}

/**
 * Times for one calendar day at one place, as UTC instants.
 * @param {number} year
 * @param {number} month 1-12
 * @param {number} day
 * @param {{lat:number, lon:number, fajrAngle?:number, ishaAngle?:number, asrFactor?:number, maghribMinutes?:number}} place
 */
export function computeTimes(year, month, day, place) {
    const lat = place.lat;
    const lon = place.lon;
    const fajrAngle = place.fajrAngle == null ? 19.5 : place.fajrAngle;
    const ishaAngle = place.ishaAngle == null ? 17.5 : place.ishaAngle;
    const asrFactor = place.asrFactor == null ? 1 : place.asrFactor;
    const maghribMinutes = place.maghribMinutes == null ? 0 : place.maghribMinutes;

    const jd = julianDay(year, month, day);
    const { dec, eqt } = sunPosition(jd);
    const noonUTC = 12 - lon / 15 - eqt; // hours UTC

    const rise = angleTime(0.833, lat, jd, true).t;
    const fajrT = angleTime(fajrAngle, lat, jd, true).t;
    const ishaT = angleTime(ishaAngle, lat, jd, false).t;

    // Asr: shadow length equals `asrFactor` times the object height plus its noon shadow.
    const asrAngle = -Math.atan(1 / (asrFactor + Math.tan(Math.abs(lat - dec) * D2R))) * R2D;
    const asrT = angleTime(asrAngle, lat, jd, false).t;

    const base = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
    const at = (hours) => new Date(Math.ceil((base + hours * 3600000) / 60000) * 60000);

    return {
        fajr: at(noonUTC - fajrT),
        sunrise: at(noonUTC - rise),
        dhuhr: at(noonUTC),
        asr: at(noonUTC + asrT),
        maghrib: at(noonUTC + rise + maghribMinutes / 60),
        isha: at(noonUTC + ishaT),
    };
}

const CAIRO = 'Africa/Cairo';

/** Wall-clock parts of an instant in a time zone. */
export function zonedParts(date, timeZone) {
    const fmt = new Intl.DateTimeFormat('en-GB', {
        timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    });
    const parts = {};
    for (const p of fmt.formatToParts(date)) {
        if (p.type !== 'literal') parts[p.type] = Number(p.value);
    }
    if (parts.hour === 24) parts.hour = 0;
    return parts;
}

/** The calendar date (YYYY-MM-DD) in a time zone at a given instant. */
export function dateKey(date, timeZone = CAIRO) {
    const p = zonedParts(date, timeZone);
    return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/** Minutes since local midnight in a time zone. */
export function minutesOfDay(date, timeZone = CAIRO) {
    const p = zonedParts(date, timeZone);
    return p.hour * 60 + p.minute + p.second / 60;
}

/** UTC offset of a time zone at an instant, in minutes. */
export function offsetMinutes(date, timeZone = CAIRO) {
    const p = zonedParts(date, timeZone);
    const asUTC = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    return Math.round((asUTC - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

/** Times for a local calendar date at a place, in a time zone. */
export function timesForLocalDate(dateKeyStr, place, timeZone = CAIRO) {
    const [y, m, d] = dateKeyStr.split('-').map(Number);
    return computeTimes(y, m, d, place);
}

export const PRAYERS = [
    { key: 'fajr', name: 'الفجر' },
    { key: 'dhuhr', name: 'الظهر' },
    { key: 'asr', name: 'العصر' },
    { key: 'maghrib', name: 'المغرب' },
    { key: 'isha', name: 'العشاء' },
];
