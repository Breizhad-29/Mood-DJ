'use strict';
// 2.71.2 (Luc, 14 décembre) : « fais aussi pour l'heure et le nom de la station », puis « regarde aussi pour que la
// météo passe en prévisionnel pour le lendemain et/ou le surlendemain », et « la météo est donnée à l'instant : peut-être
// ajouter aussi le prévisionnel pour la journée en cours, mais du coup il faudrait espacer les points météo ».
// Dans ses journaux, « vingt et une heures quatre sur Mood DJ » revenait dans près d'une intervention sur quatre.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadPanel, loadBackground } = require('./helpers');

const J = (x) => JSON.parse(JSON.stringify(x));
const GEO = { results: [{ name: 'Rennes', latitude: 48.11, longitude: -1.67 }] };
// Lundi 14 décembre 2026 : de la pluie l'après-midi (risque fort), un ciel couvert le soir, quelques nuages la nuit ;
// mardi couvert avec un risque de pluie de 45 %, mercredi pluvieux.
function forecast(nowTime, over) {
  const time = [];
  const code = [];
  const temp = [];
  const rain = [];
  for (const d of ['2026-12-14', '2026-12-15', '2026-12-16']) {
    for (let h = 0; h < 24; h++) {
      time.push(d + 'T' + String(h).padStart(2, '0') + ':00');
      const today = d === '2026-12-14';
      code.push(today && h >= 12 && h < 18 ? 61 : today && h >= 18 ? 3 : 2);
      temp.push(today && h >= 12 && h < 18 ? 9 + (h % 3) : h < 7 ? 4 : 7);
      rain.push(today && h >= 12 && h < 18 ? 80 : 10);
    }
  }
  const fc = {
    current: { time: '2026-12-14T' + nowTime, temperature_2m: 8.4, weather_code: 3, is_day: 1 },
    hourly: { time, temperature_2m: temp, weather_code: code, precipitation_probability: rain },
    daily: { time: ['2026-12-14', '2026-12-15', '2026-12-16'], weather_code: [61, 3, 63], temperature_2m_min: [4, 5.4, 2.6], temperature_2m_max: [11, 10.6, 8.2], precipitation_probability_max: [80, 45, 90] }
  };
  return Object.assign(fc, over || {});
}
async function weather(nowTime, over) {
  const urls = [];
  const bg = loadBackground({ fetch: async (u) => { urls.push(u); return { json: async () => (/geocoding/.test(u) ? GEO : forecast(nowTime, over)) }; } });
  return { w: J(await bg.run("getWeather({ city: 'Rennes' })")), urls };
}

test('météo : à l’instant, la suite de la journée selon l’heure, demain et après-demain, en un seul appel', async () => {
  const { w, urls } = await weather('07:45');
  assert.equal(urls.length, 2);
  assert.match(urls[1], /current=temperature_2m,weather_code,is_day/);
  assert.match(urls[1], /hourly=temperature_2m,weather_code,precipitation_probability/);
  assert.match(urls[1], /daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max/);
  assert.match(urls[1], /forecast_days=3/);
  assert.equal(w.temp, 8);
  assert.equal(w.desc, 'ciel couvert', 'la météo à l’instant ne change pas');
  // Le matin : l'après-midi.
  assert.equal(w.later.label, 'cet après-midi');
  assert.equal(w.later.desc, 'pluie');
  assert.deepEqual([w.later.min, w.later.max, w.later.rain], [9, 11, 80]);
  // Demain et après-demain, avec leur jour.
  assert.deepEqual(w.days.map((d) => [d.label, d.day, d.dayEn, d.desc, d.min, d.max, d.rain]),
    [['demain', 'mardi', 'Tuesday', 'ciel couvert', 5, 11, 45], ['après-demain', 'mercredi', 'Wednesday', 'pluie', 3, 8, 90]]);
  // L'après-midi : la soirée ; le soir : la nuit jusqu'à 7 h ; après minuit : jusqu'à 7 h.
  const at = async (t) => (await weather(t)).w.later;
  assert.equal((await at('15:30')).label, 'ce soir');
  assert.equal((await at('15:30')).desc, 'ciel couvert');
  const night = await at('21:15');
  assert.equal(night.label, 'cette nuit');
  assert.equal(night.desc, 'quelques nuages', 'la fin de soirée couverte compte moins que la nuit');
  assert.deepEqual([night.min, night.max], [4, 7]);
  const late = await at('02:15');
  assert.equal(late.label, 'cette nuit');
  assert.deepEqual([late.min, late.max], [4, 4], 'de 3 h à 6 h, pas la journée qui suit');
  assert.equal((await at('13:30')).label, 'cet après-midi', 'en début d’après-midi, il reste l’après-midi');
});

test('météo : une bruine sans vrai risque ne passe pas devant, et des prévisions absentes laissent la météo à l’instant', async () => {
  const fc = forecast('09:00');
  fc.hourly.weather_code = fc.hourly.weather_code.map((c, i) => (i >= 12 && i < 18 ? (i % 2 ? 51 : 3) : c));
  fc.hourly.precipitation_probability = fc.hourly.precipitation_probability.map((r, i) => (i >= 12 && i < 18 ? 5 : r));
  const { w } = await weather('09:00', { hourly: fc.hourly });
  assert.equal(w.later.desc, 'ciel couvert', 'bruine trois heures sur six, mais 5 % de risque');
  // Sans heure par heure ni jours : la météo à l'instant, comme avant.
  const bare = await weather('09:00', { hourly: undefined, daily: undefined });
  assert.equal(bare.w.desc, 'ciel couvert');
  assert.equal(bare.w.later, null);
  assert.deepEqual(bare.w.days, []);
});

test('météo : ce que disent les phrases, en français et en anglais', async () => {
  const p = loadPanel();
  p.__w = (await weather('07:45')).w;
  const fr = (k) => p.run("fmtWeather(__w, '" + k + "')");
  const en = (k) => p.run("fmtWeatherEn(__w, '" + k + "')");
  assert.equal(fr('now'), '8 degrés à Rennes, ciel couvert');
  assert.equal(p.run('fmtWeather(__w)'), '8 degrés à Rennes, ciel couvert', 'sans moment : à l’instant, comme avant');
  assert.equal(fr('today'), '8 degrés à Rennes, ciel couvert ; cet après-midi, pluie, de 9 à 11 degrés');
  assert.equal(fr('tomorrow'), 'demain mardi à Rennes, ciel couvert, de 5 à 11 degrés, risque de pluie 45 %');
  assert.equal(fr('days'), 'demain mardi à Rennes, ciel couvert, de 5 à 11 degrés, risque de pluie 45 % ; mercredi, pluie, de 3 à 8 degrés');
  assert.equal(en('today'), '8 degrees in Rennes, overcast; this afternoon, rain, from 9 to 11 degrees');
  assert.equal(en('days'), 'tomorrow, Tuesday, in Rennes: overcast, from 5 to 11 degrees, 45% chance of rain; Wednesday: rain, from 3 to 8 degrees');
  // Le même temps tout à l'heure : « pareil ».
  p.__w = (await weather('15:30')).w;
  assert.equal(fr('today'), '8 degrés à Rennes, ciel couvert ; ce soir, pareil, 7 degrés');
  assert.equal(en('today'), '8 degrees in Rennes, overcast; this evening, more of the same, 7 degrees');
  // Une prévision qui manque : la météo à l'instant.
  p.run('__w.days = []; __w.later = null;');
  assert.equal(fr('tomorrow'), '8 degrés à Rennes, ciel couvert');
  assert.equal(fr('today'), '8 degrés à Rennes, ciel couvert');
});

test('météo : ce que dit chaque point, selon l’heure, jamais deux fois de suite le même', async () => {
  const p = loadPanel();
  p.__w = (await weather('07:45')).w;
  const draw = (hour, n) => {
    const seen = {};
    let last = '';
    let twice = 0;
    for (let i = 0; i < n; i++) {
      const k = p.run('weatherWhen(__w, ' + hour + ', ' + JSON.stringify(last) + ')');
      if (k === last) twice++;
      seen[k] = (seen[k] || 0) + 1;
      last = k;
    }
    return { seen, twice };
  };
  for (const h of [2, 8, 15, 21]) assert.equal(draw(h, 300).twice, 0, 'jamais deux fois le même, à ' + h + ' h');
  const night = draw(2, 300).seen;
  assert.ok(!night.tomorrow && !night.days, 'après minuit, pas de « demain » : ' + JSON.stringify(night));
  const morning = draw(8, 600).seen;
  assert.ok(!morning.days, 'le matin, pas encore après-demain');
  assert.ok(morning.today > morning.tomorrow, JSON.stringify(morning));
  const evening = draw(21, 600).seen;
  assert.ok(evening.tomorrow > evening.now && evening.days > 0, 'le soir, surtout demain : ' + JSON.stringify(evening));
  // Seulement ce que la météo reçue permet de dire.
  p.run('__w.days = []; __w.later = null;');
  assert.deepEqual(Object.keys(draw(21, 50).seen), ['now']);
  assert.equal(p.run('weatherWhen(null, 21, "")'), 'now');
});

test('plan : l’heure et la station jamais ensemble (sauf l’intro), espacées ; la météo espacée, sans la station', () => {
  const p = loadPanel();
  p.run("var __s = { lastLines: [], played: [], queue: [] }; var __plans = [];" +
    "for (var i = 0; i < 2400; i++) { var at = 1e12 + i * 3 * 6e4; var kind = i === 0 ? 'intro' : i % 3 === 0 ? 'interlude' : 'talkover';" +
    " var pl = planAnnouncement(__s, kind, { title: 'A', artist: 'B' }, { title: 'C', artist: 'D', key: 'k' + i }, at, null, 0, false);" +
    " __plans.push({ at: at, kind: kind, t: !!pl.sayTime, st: !!pl.sayStation, w: !!pl.sayWeather }); }");
  const plans = J(p.run('__plans'));
  assert.ok(plans[0].t && plans[0].st, 'l’intro : l’heure et la station');
  const rest = plans.slice(1);
  assert.equal(rest.filter((x) => x.t && x.st).length, 0, 'jamais les deux dans la même intervention');
  assert.equal(rest.filter((x) => x.w && x.st).length, 0, 'la météo sans le nom de la station');
  assert.equal(rest.filter((x) => x.w && x.kind !== 'interlude').length, 0, 'la météo en vraie pause seulement');
  const gaps = (k) => {
    const at = plans.filter((x) => x[k]).map((x) => x.at);
    return at.slice(1).map((a, i) => (a - at[i]) / 6e4);
  };
  const min = (a) => Math.min(...a);
  const avg = (a) => a.reduce((n, x) => n + x, 0) / a.length;
  assert.ok(min(gaps('t')) >= 25, 'l’heure, au plus toutes les 25 minutes : ' + min(gaps('t')));
  assert.ok(min(gaps('st')) >= 20, 'la station, au plus toutes les 20 minutes : ' + min(gaps('st')));
  // 2.77.0 : la météo toutes les deux heures (réglage « normale »).
  assert.ok(min(gaps('w')) >= 120, 'la météo, au plus toutes les 120 minutes : ' + min(gaps('w')));
  // Pas oubliées non plus : en moyenne, pas loin de l'écart voulu (des interludes toutes les 9 minutes ici).
  assert.ok(avg(gaps('t')) < 45, 'heure : ' + avg(gaps('t')));
  assert.ok(avg(gaps('st')) < 45, 'station : ' + avg(gaps('st')));
  assert.ok(avg(gaps('w')) < 150, 'météo : ' + avg(gaps('w')));
  // Bien moins souvent qu'avant : moins d'une intervention sur six donne l'heure, moins d'une sur cinq la station.
  assert.ok(rest.filter((x) => x.t).length < rest.length / 6);
  assert.ok(rest.filter((x) => x.st).length < rest.length / 5);
});

test('façons de dire l’heure et la station : tirées par Mood DJ, jamais une des deux dernières', () => {
  const p = loadPanel();
  p.run('var __v = {}; var __t = []; var __st = []; for (var i = 0; i < 300; i++) { __t.push(drawWay(TIME_WAYS, __v, "timeWays")); __st.push(drawWay(STATION_WAYS, __v, "stationWays")); }');
  for (const [list, all] of [[J(p.run('__t')), J(p.run('TIME_WAYS'))], [J(p.run('__st')), J(p.run('STATION_WAYS'))]]) {
    for (let i = 2; i < list.length; i++) assert.ok(list[i] !== list[i - 1] && list[i] !== list[i - 2], 'répétée de trop près : ' + list[i]);
    assert.equal(new Set(list).size, all.length, 'toutes les façons servent');
  }
  assert.ok(J(p.run('TIME_WAYS')).some((x) => /arrondie/.test(x)));
  assert.ok(J(p.run('STATION_WAYS')).some((x) => /ici Mood DJ/.test(x)));
  assert.ok(J(p.run('STATION_WAYS')).some((x) => /vous êtes bien sur Mood DJ/.test(x)));
});

test('« … heures … sur Mood DJ » devient une formule toute faite : passée à l’antenne, elle part au repos', () => {
  const p = loadPanel();
  p.run('learn.formulas = {};');
  assert.equal(p.run("stockFormula('Il est vingt-deux heures dix sur Mood DJ.')"), null, 'pas encore entendue');
  p.run("noteFormulas('Vingt et une heures quatre sur Mood DJ, et on enchaîne.')");
  assert.equal(J(p.run("stockFormula('Il est vingt-deux heures dix sur Mood DJ.')")).why, 'formule');
  assert.equal(p.run("stockFormula('Il est vingt-deux heures dix. Ici Mood DJ, la suite arrive.')"), null, 'deux phrases : rien à redire');
  assert.equal(p.run("stockFormula('Vous êtes bien sur Mood DJ, la suite arrive.')"), null);
});

test('consignes : l’heure et la station dites à la façon tirée, pas dans la même phrase ; la prévision avec son moment', async () => {
  const bg = loadBackground();
  const base = "kind: 'interlude', host: 'Jeff', cohost: 'Laeti', duo: true, turns: 3, lang: 'fr', next: 'X de Y', previous: 'Z de W', time: 'vingt et une heures quatre', partOfDay: 'soirée'";
  await bg.run('writeAnnouncement({ ' + base + ", sayTime: true, sayStation: false, timeWay: 'arrondie, comme on la dit entre amis', weather: 'demain mardi à Rennes, ciel couvert, de 5 à 11 degrés', weatherWhen: 'tomorrow' })");
  let user = bg.__calls[0].body.messages[0].content;
  assert.match(user, /Heure : vingt et une heures quatre \(soirée\), donne-la : arrondie, comme on la dit entre amis\./);
  assert.match(user, /ne mentionne pas : [^\n]*le nom de la station/);
  assert.match(user, /Météo, à dire brièvement, comme une info glissée en passant et pas comme un bulletin \(les prévisions de demain, en disant le moment avec tes mots ; aucun chiffre de plus que ceux-ci ; relie-la à ce qui se dit, ou dis-la à part, jamais avec « ça tombe bien »\) : demain mardi à Rennes/);
  assert.doesNotMatch(user, /Météo actuelle/);
  // La station seule, à la façon tirée ; la météo à l'instant, comme avant.
  await bg.run('writeAnnouncement({ ' + base + ", sayTime: false, sayStation: true, stationWay: '« vous êtes bien sur Mood DJ »', weather: '8 degrés à Rennes, ciel couvert', weatherWhen: 'now' })");
  user = bg.__calls[1].body.messages[0].content;
  assert.match(user, /Glisse le nom de la station, Mood DJ : « vous êtes bien sur Mood DJ »\./);
  assert.match(user, /ne mentionne pas : [^\n]*l'heure/);
  assert.match(user, /Météo actuelle, à dire brièvement : 8 degrés à Rennes, ciel couvert/);
  assert.doesNotMatch(user, /pas dans la même phrase/);
  // La suite de la journée, puis demain et après-demain.
  await bg.run('writeAnnouncement({ ' + base + ", weather: '8 degrés ; ce soir, pareil', weatherWhen: 'today' })");
  assert.match(bg.__calls[2].body.messages[0].content, /le temps à l'instant, puis la suite de la journée/);
  await bg.run('writeAnnouncement({ ' + base + ", weather: 'demain… ; mercredi…', weatherWhen: 'days' })");
  assert.match(bg.__calls[3].body.messages[0].content, /les prévisions de demain et d'après-demain/);
  // L'intro : les deux, mais pas dans la même phrase.
  await bg.run("writeAnnouncement({ kind: 'intro', host: 'Jeff', cohost: 'Laeti', duo: true, turns: 2, lang: 'fr', next: 'X de Y', time: 'vingt et une heures quatre', partOfDay: 'soirée', sayTime: true, sayStation: true })");
  user = bg.__calls[4].body.messages[0].content;
  assert.match(user, /Heure : vingt et une heures quatre \(soirée\), donne-la\./);
  assert.match(user, /L'heure et le nom de la station, pas dans la même phrase \(jamais « … heures … sur Mood DJ »\)\./);
});

test('de bout en bout : le point météo et les façons de dire partent avec l’intervention', async () => {
  const p = loadPanel();
  p.__w = (await weather('21:15')).w;
  p.run("var __pays = []; claude = async (action, payload) => { if (action === 'weather') return JSON.parse(JSON.stringify(__w)); if (action === 'announce') { __pays.push(JSON.parse(JSON.stringify(payload))); return 'Bon, on continue.'; } return {}; };" +
    "factsFor = async () => ({ text: '', src: '' }); genreFacts = async () => null; speak = async () => {}; call = async () => ({ ok: true }); callSafe = async () => ({ ok: true }); store = () => {}; dlog = () => {}; render = () => {}; toldCache = {}; airJournal = []; wikiCache = {};" +
    "Object.assign(settings, { radio: true, radioFreq: 'every', claudeAnnounce: true, guestFreq: 0, hostPicks: 0, loreLevel: 0, voiceEngine: 'systeme', hostName: 'Alex', uiLang: 'fr', weatherCity: 'Rennes', duo: false }); hasKey = true; weatherCache = { city: '', at: 0, data: null };" +
    "var __t = (k) => ({ key: 'k' + k, title: 'Titre ' + k, artist: 'Artiste ' + k, energy: 3 });" +
    "var __s = { id: 's1', sel: clone(DEFAULT_SEL), queue: [__t(2), __t(3)], played: [__t(0)], lastLines: [], startedAt: Date.now(), transitions: 1, status: 'playing', variety: { angles: [], timeAt: 0, weatherAt: 0, stationAt: 0, momentAt: 0, weatherWhen: 'now' } };");
  await p.run("prepareAnnouncement(__s, 'interlude', __t(1), __s.queue[0], new Date(2026, 11, 14, 21, 15).getTime(), { voice: 'later' })");
  const pay = J(p.run('__pays[0]'));
  assert.ok(pay.weather, 'un point météo');
  assert.ok(['today', 'tomorrow', 'days'].includes(pay.weatherWhen), 'pas deux fois de suite à l’instant : ' + pay.weatherWhen);
  assert.equal(p.run('__s.variety.weatherWhen'), pay.weatherWhen);
  assert.equal(pay.sayStation, false, 'avec la météo, pas le nom de la station');
  assert.equal(pay.sayTime, true);
  assert.ok(J(p.run('TIME_WAYS')).includes(pay.timeWay), 'la façon de dire l’heure : ' + pay.timeWay);
  assert.equal(pay.stationWay, '');
  // Sans ville, pas de point météo : l'heure de la météo est rendue.
  p.run("settings.weatherCity = ''; __pays.length = 0; __s.variety = { angles: [], timeAt: 0, weatherAt: 0, stationAt: 0, momentAt: 0 };");
  await p.run("prepareAnnouncement(__s, 'interlude', __t(1), __s.queue[0], new Date(2026, 11, 14, 21, 15).getTime(), { voice: 'later' })");
  const bare = J(p.run('__pays[0]'));
  assert.equal(bare.weather, '');
  assert.equal(bare.weatherWhen, '');
  assert.equal(p.run('__s.variety.weatherAt'), 0);
});
