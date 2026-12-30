import { PRAYERS, dateKey, timesForLocalDate } from './prayer.js';

const CITIES = [
    { id: 'alexandria', name: 'الإسكندرية', lat: 31.2001, lon: 29.9187 },
    { id: 'cairo', name: 'القاهرة', lat: 30.0444, lon: 31.2357 },
    { id: 'mansoura', name: 'المنصورة', lat: 31.0409, lon: 31.3785 },
    { id: 'tanta', name: 'طنطا', lat: 30.7865, lon: 31.0004 },
    { id: 'asyut', name: 'أسيوط', lat: 27.1809, lon: 31.1837 },
    { id: 'aswan', name: 'أسوان', lat: 24.0889, lon: 32.8998 },
    { id: 'hurghada', name: 'الغردقة', lat: 27.2579, lon: 33.8116 },
];

const TIME_ZONE = 'Africa/Cairo';
const STORE_KEY = 'salati-city';

const timeFormat = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: TIME_ZONE });
const dateFormat = new Intl.DateTimeFormat('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: TIME_ZONE });

const ROWS = [
    { key: 'fajr', name: 'الفجر' },
    { key: 'dhuhr', name: 'الظهر' },
    { key: 'asr', name: 'العصر' },
    { key: 'maghrib', name: 'المغرب' },
    { key: 'isha', name: 'العشاء' },
];

const el = {
    label: document.getElementById('next-label'),
    name: document.getElementById('next-name'),
    time: document.getElementById('next-time'),
    marker: document.getElementById('next-marker'),
    count: document.getElementById('next-count'),
    timesLabel: document.getElementById('times-label'),
    rows: document.getElementById('rows'),
    caption: document.getElementById('caption'),
    chips: document.getElementById('chips'),
    copy: document.getElementById('copy'),
    adhanAudio: document.getElementById('adhan-audio'),
    ayahAudio: document.getElementById('ayah-audio'),
    adhanBtn: document.getElementById('adhan-btn'),
    ayahBtn: document.getElementById('ayah-btn'),
    warn: document.getElementById('sound-warn'),
};

function clock(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return `${h}:${pad(m)}:${pad(s)}`;
}

function splitTime(date) {
    const [time, marker] = timeFormat.format(date).split(' ');
    return { time, marker: marker || '' };
}

function timeText(date) {
    const { time, marker } = splitTime(date);
    return `${time} ${marker}`.trim();
}

function tomorrowKey(key) {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

function storedCity() {
    try {
        const id = localStorage.getItem(STORE_KEY);
        if (id && CITIES.some((c) => c.id === id)) return id;
    } catch (err) { /* private mode */ }
    return 'alexandria';
}

let cityId = storedCity();

function city() {
    return CITIES.find((c) => c.id === cityId) || CITIES[0];
}

/* ---------- sound ---------- */

let soundReady = false;
let needsTap = false;
let playedStamp = '';
let preStamp = '';
let lastTick = 0;

function showWarn(show) {
    needsTap = show;
    el.warn.hidden = !show;
}

function unlockSound() {
    soundReady = true;
    showWarn(false);
}

['pointerdown', 'touchstart', 'keydown', 'wheel'].forEach((name) => {
    document.addEventListener(name, unlockSound, { once: true, passive: true });
});

function stopAll() {
    [el.adhanAudio, el.ayahAudio].forEach((audio) => {
        if (!audio) return;
        audio.pause();
        audio.currentTime = 0;
    });
}

function playCue(kind) {
    const audio = kind === 'adhan' ? el.adhanAudio : el.ayahAudio;
    if (!audio) return;
    stopAll();
    audio.muted = false;
    const attempt = audio.play();
    if (attempt && typeof attempt.catch === 'function') {
        attempt.catch(() => {
            soundReady = false;
            showWarn(true);
        });
    }
}

el.adhanAudio.addEventListener('play', () => { el.adhanBtn.textContent = 'أوقف الأذان'; });
el.adhanAudio.addEventListener('pause', () => { el.adhanBtn.textContent = 'اسمع الأذان'; });
el.adhanAudio.addEventListener('ended', () => { el.adhanBtn.textContent = 'اسمع الأذان'; });
el.ayahAudio.addEventListener('play', () => { el.ayahBtn.textContent = 'أوقف الآية'; });
el.ayahAudio.addEventListener('pause', () => { el.ayahBtn.textContent = 'اسمع الآية'; });
el.ayahAudio.addEventListener('ended', () => { el.ayahBtn.textContent = 'اسمع الآية'; });

el.adhanBtn.addEventListener('click', () => {
    if (!el.adhanAudio.paused) {
        el.adhanAudio.pause();
        el.adhanAudio.currentTime = 0;
        return;
    }
    playCue('adhan');
});

el.ayahBtn.addEventListener('click', () => {
    if (!el.ayahAudio.paused) {
        el.ayahAudio.pause();
        el.ayahAudio.currentTime = 0;
        return;
    }
    playCue('ayah');
});

/* ---------- city picker ---------- */

function buildChips() {
    el.chips.innerHTML = '';
    CITIES.forEach((c) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'chip';
        button.textContent = c.name;
        button.setAttribute('aria-pressed', String(c.id === cityId));
        button.addEventListener('click', () => {
            if (c.id === cityId) return;
            cityId = c.id;
            try { localStorage.setItem(STORE_KEY, cityId); } catch (err) { /* private mode */ }
            [...el.chips.children].forEach((chip, i) => chip.setAttribute('aria-pressed', String(CITIES[i].id === cityId)));
            el.timesLabel.textContent = `مواقيت اليوم في ${city().name}`;
            renderRows(true);
            tick();
        });
        el.chips.appendChild(button);
    });
}

let rowCache = { key: null, items: [], times: null };

function renderRows(force) {
    const now = new Date();
    const today = dateKey(now, TIME_ZONE);
    const key = `${today}|${cityId}`;
    if (!force && rowCache.key === key) return rowCache.items;

    const times = timesForLocalDate(today, city(), TIME_ZONE);
    el.rows.innerHTML = '';
    const items = ROWS.map((row) => {
        const li = document.createElement('li');
        const name = document.createElement('span');
        name.className = 'row-name';
        name.textContent = row.name;
        const value = document.createElement('span');
        value.className = 'row-value';
        value.textContent = timeText(times[row.key]);
        li.append(name, value);
        el.rows.appendChild(li);
        return { li, at: times[row.key], key: row.key };
    });

    el.caption.innerHTML = '';
    el.caption.append(`${dateFormat.format(now)}، والشروق `);
    const sunrise = document.createElement('bdi');
    sunrise.textContent = timeText(times.sunrise);
    el.caption.append(sunrise, '.');

    rowCache = { key, items, times };
    return items;
}

/* ---------- the clock ---------- */

function checkCues(nowMs, today, items) {
    const previous = lastTick;
    lastTick = nowMs;
    if (!previous) return;

    const before = items.find((item) => {
        const at = item.at.getTime() - 600000;
        return at > previous && at <= nowMs;
    });
    if (before && nowMs - (before.at.getTime() - 600000) <= 120000) {
        const stamp = `${today}|pre|${before.key}`;
        if (preStamp !== stamp) {
            preStamp = stamp;
            if (soundReady) playCue('ayah');
            else showWarn(true);
        }
    }

    const due = items.find((item) => item.at.getTime() > previous && item.at.getTime() <= nowMs);
    if (!due) return;
    if (nowMs - due.at.getTime() > 120000) return;
    const stamp = `${today}|${due.key}`;
    if (playedStamp === stamp) return;
    playedStamp = stamp;
    if (!soundReady) {
        showWarn(true);
        return;
    }
    playCue('adhan');
}

function tick() {
    const now = new Date();
    const today = dateKey(now, TIME_ZONE);
    const items = renderRows(false);
    const sequence = ROWS.map((row) => ({ key: row.key, name: row.name, at: rowCache.times[row.key] }));
    const upcoming = sequence.find((prayer) => prayer.at.getTime() > now.getTime());

    let next = upcoming;
    if (!next) {
        const later = timesForLocalDate(tomorrowKey(today), city(), TIME_ZONE);
        next = { key: 'fajr', name: 'الفجر', at: later.fajr };
    }

    const nextTime = splitTime(next.at);
    el.label.textContent = upcoming ? 'الصلاة القادمة' : 'الصلاة القادمة، بكرة';
    el.name.textContent = next.name;
    el.time.textContent = nextTime.time;
    el.marker.textContent = nextTime.marker;
    el.count.textContent = clock(next.at.getTime() - now.getTime());

    items.forEach((item) => {
        item.li.classList.toggle('is-next', Boolean(upcoming) && item.key === next.key);
    });

    checkCues(now.getTime(), today, items);
}

if (el.copy) el.copy.addEventListener('click', async () => {
    const url = location.origin + location.pathname;
    try {
        await navigator.clipboard.writeText(url);
        el.copy.textContent = 'اتنسخ';
    } catch (err) {
        const field = document.createElement('textarea');
        field.value = url;
        document.body.appendChild(field);
        field.select();
        try { document.execCommand('copy'); el.copy.textContent = 'اتنسخ'; } catch (e) { el.copy.textContent = url; }
        field.remove();
    }
    setTimeout(() => { el.copy.textContent = 'انسخ الرابط'; }, 2200);
});

el.timesLabel.textContent = `مواقيت اليوم في ${city().name}`;
buildChips();
renderRows(true);
lastTick = 0;
tick();
setInterval(tick, 1000);

/* Keep the clock tied to the device: recompute the moment the app opens or
   comes back to the front, so a phone that slept never shows a stale next prayer. */
const resume = () => {
    lastTick = 0;
    rowCache = { key: null, items: [], times: null };
    renderRows(true);
    tick();
};
document.addEventListener('visibilitychange', resume);
window.addEventListener('focus', resume);
window.addEventListener('pageshow', resume);
window.addEventListener('online', resume);

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
}
