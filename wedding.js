'use strict';

// Public event details. Only the organizer can publish changes to event.json.
const Wedding = (() => {
  const key = 'wedding-demo:v3:';
  const clock = /^([01]\d|2[0-3]):[0-5]\d$/;
  function check(ok, text='Проверьте заполненные поля.') {
    if (!ok) throw new Error(text);
  }
  function text(input, length, required=false) {
    check(typeof input === 'string' && input.length <= length);
    const clean = input.trim();
    check(!required || clean.length > 0);
    return clean;
  }
  function event(input) {
    const cfg = {};
    for (const field of ['date','time','zone','deadline','venue','address','hint','route','dress','album']) {
      cfg[field] = text(field === 'dress' ? input[field].replace(/[\r\n]+/g,' ') : input[field], ['hint','route','dress','album'].includes(field) ? 700 : 200);
    }
    for (const d of [cfg.date,cfg.deadline]) {
      if (!d) continue;
      check(/^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d)) &&
        new Date(d).toISOString().slice(0,10) === d, 'Проверьте дату.');
    }
    check(!cfg.date || !cfg.deadline || cfg.date >= cfg.deadline, 'Срок ответа должен быть не позже дня свадьбы.');
    check(clock.test(cfg.time),'Проверьте время начала.');
    try { new Intl.DateTimeFormat('ru-RU',{timeZone:cfg.zone}); }
    catch { throw new Error('Проверьте часовой пояс, например Europe/Moscow.'); }
    for (const field of ['route','album']) {
      const value = cfg[field];
      if (!value) continue;
      let url;
      try { url = new URL(value); } catch {}
      check(url && url.protocol === 'https:' && !url.username && !url.password &&
        !/[\s\\]/.test(value), 'Проверьте ссылку на карту или альбом. Нужен адрес с https://');
    }
    for (const field of ['agenda','palette']) {
      check(Array.isArray(input[field]) && input[field].length <= 16, 'Допустимо до 16 строк в списке.');
    }
    cfg.agenda = input.agenda.map(entry => {
      check(clock.test(entry.time),'Проверьте время в программе.');
      return {time:entry.time, name:text(entry.name,120,true)};
    });
    cfg.palette = input.palette.map(item => {
      check(/^#[a-f0-9]{6}$/i.test(item.hex),'Проверьте цвет.');
      return {hex:item.hex, name:text(item.name,35,true)};
    });
    check(typeof input.wishes === 'boolean');
    cfg.wishes = input.wishes;
    return cfg;
  }
  function card(value) {
    check(/^[0-9a-f]{24}$/.test(value.id));
    check(Array.isArray(value.guests) && value.guests.length >= 1 && value.guests.length <= 16,
      'Укажите от 1 до 16 гостей.');
    return {id:value.id, greeting:text(value.greeting,180,true), guests:value.guests.map(name=>text(name,65,true))};
  }
  function read(name,fallback) {
    const stored = localStorage.getItem(key + name);
    return stored === null ? fallback : JSON.parse(stored);
  }
  function write(name,value) {
    try { localStorage.setItem(key + name, JSON.stringify(value)); }
    catch { throw new Error('Не удалось сохранить данные. Проверьте доступ к хранилищу браузера.'); }
  }
  const invitations = () => read('cards',[]).map(card);
  function reply(invite) {
    const saved = read('reply:' + invite.id,null);
    if (!saved || saved.answers.length !== invite.guests.length) return null;
    return saved;
  }
  function encode(value) {
    const bytes = new TextEncoder().encode(JSON.stringify(value));
    return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  }
  function decode(hash) {
    check(hash.length < 64000);
    const raw = atob(hash.replaceAll('-','+').replaceAll('_','/'));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(raw,c=>c.charCodeAt(0))));
  }
  const base = new URL('./', document.currentScript.src);
  async function published() {
    const path = new URL('event.json',base);
    path.searchParams.set('v', Math.floor(Date.now()/30000));
    const controller = new AbortController();
    const timeout = setTimeout(()=>controller.abort(),8000);
    try {
      const response = await fetch(path,{cache:'no-store',signal:controller.signal});
      check(response.ok);
      const data = await response.json();
      return {version:text(data.version,64,true),event:event(data.event)};
    } finally {clearTimeout(timeout);}
  }
  return {key, event, card, read, write, invitations, reply, encode, decode, published, root:base.href};
})();
