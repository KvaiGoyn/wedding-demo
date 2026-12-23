'use strict';

const $ = selector => document.querySelector(selector);
const el = (tag, text, cls) => {
  const part = document.createElement(tag);
  part.textContent = text || '';
  if (cls) part.className = cls;
  return part;
};
const create = $('#invite');
const options = $('#settings');

const base = Wedding.root;
let published;
const error = $('#loadError');

async function copy(button, href) {
  try {
    await navigator.clipboard.writeText(href);
    button.textContent = 'Скопировано';
    setTimeout(() => button.textContent = 'Скопировать ссылку', 1800);
  } catch {
    window.prompt('Скопируйте ссылку',href);
  }
}

function tab(guests) {
  $('#guests').hidden = !guests;
  $('#config').hidden = guests;
  $('#toGuests').setAttribute('aria-pressed',String(guests));
  $('#toEvent').setAttribute('aria-pressed',String(!guests));
  if (guests) refresh();
}
$('#toGuests').onclick = () => { history.replaceState(null,'','#guests'); tab(true); };
$('#toEvent').onclick = () => { history.replaceState(null,'','#settings'); tab(false); };
$('#preview').href = base;
for (const button of document.querySelectorAll('.copyDemo')) button.onclick = () => copy(button,base);

function inviteOpen(show) {
  create.hidden = !show;
  $('#add').setAttribute('aria-expanded',String(show));
  if (show) create.elements.greeting.focus();
}
$('#add').onclick = () => inviteOpen(create.hidden);
$('#cancel').onclick = () => inviteOpen(false);

function makeRow(invitation) {
  const item = el('article','','item');
  const title = el('div','','item-title');
  const visit = el('a','Открыть','textLink');
  visit.href = invitation.path === '/' ? base : base + invitation.path;
  visit.target = '_blank';
  visit.rel = 'noopener noreferrer';
  const actions = el('div','','row');
  actions.append(visit);
  if (invitation.path !== '/') {
    const copyLink = el('button','Скопировать ссылку','textLink');
    copyLink.onclick = () => copy(copyLink, visit.href);
    actions.append(copyLink);
  }
  title.append(el('h4', invitation.greeting), actions);
  item.append(title);
  invitation.guests.forEach((g, i) => {
    const answer = invitation.answers?.[i];
    const text = answer ? (answer.yes ? 'Приду' : 'Не смогу') : 'Ещё не ответил';
    const when = invitation.updated ? new Date(invitation.updated).toLocaleString('ru-RU',
      {dateStyle:'short', timeStyle:'short'}) : '';
    const line = el('div','','guest');
    line.append(el('strong',g), el('span',text), el('span',answer?.drinks.join(', ')), el('span',when));
    item.append(line);
  });
  return item;
}

function drawRows(rows) {
  const actual = rows.filter(r => r.path !== '/');
  const guests = actual.flatMap(r => r.guests.map((name,i) => r.answers?.[i]));
  const yes = guests.filter(item => item?.yes).length;
  const no = guests.filter(item => item?.yes === false).length;
  $('#totals').textContent = 'Приглашено ' + guests.length + ' · Придут ' + yes +
    ' · Не смогут ' + no + ' · Ждём ответ ' + (guests.length - yes - no);
  $('#list').replaceChildren(...actual.map(makeRow));
  $('#demo').replaceChildren(makeRow(rows.find(r => r.path === '/')));
}

function color(value = {hex:'#d9af95', name:''}) {
  const row = el('div','','color');
  const tone = el('input');
  tone.type = 'color';
  tone.value = value.hex;
  tone.setAttribute('aria-label','Цвет');
  const label = el('input');
  label.type = 'text';
  label.required = true;
  label.maxLength = 35;
  label.value = value.name;
  label.placeholder = 'Название цвета';
  label.setAttribute('aria-label','Название цвета');
  const remove = el('button','Убрать','textLink');
  remove.type = 'button';
  remove.onclick = () => { row.remove(); edited(); };
  row.append(tone, label, remove);
  $('#palette').append(row);
  return label;
}
function edited() {
  options.querySelector('[role=status]').textContent = '';
}
options.oninput = edited;
$('#addColor').onclick = () => { edited(); color().focus(); };

function populate(data) {
  const cfg = data.event;
  for (const key of ['date','time','zone','deadline','venue','address','hint','route','dress','album']) {
    options.elements[key].value = cfg[key];
  }
  options.elements.agenda.value = cfg.agenda.map(e => e.time + ' ' + e.name).join('\n');
  options.elements.wishes.checked = cfg.wishes;
  $('#palette').replaceChildren();
  cfg.palette.forEach(color);
}

const lines = value => value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
function config() {
  const event = Object.fromEntries(new FormData(options));
  event.wishes = options.elements.wishes.checked;
  event.agenda = lines(event.agenda).map(entry => {
    const match = /^(\d\d:\d\d)\s+(.+)$/.exec(entry);
    if (!match) throw new Error('Укажите время и событие в формате «17:00 Церемония».');
    return {time:match[1], name:match[2]};
  });
  event.palette = Array.from(document.querySelectorAll('.color'), row => ({
    hex:row.querySelector('input[type=color]').value, name:row.querySelector('input[type=text]').value
  }));
  return event;
}

async function submit(form, action) {
  const button = form.querySelector('button:not([type])');
  const error = form.querySelector('[role=alert]');
  if (button.disabled) return;
  button.disabled = true;
  error.textContent = '';
  try { await action(); }
  catch (err) { error.textContent = err.message; }
  finally { button.disabled = false; }
}


function rows() {
  const values = Wedding.invitations().map(invite => ({
    ...invite, ...Wedding.reply(invite), path:'?card=3#i=' + Wedding.encode(invite)
  }));
  values.push({greeting:'Дорогой вайбкодер и бармен Илюха!',path:'/',guests:['Илюха']});
  return values;
}
function refresh() {
  try {
    drawRows(rows());
    error.textContent = '';
  } catch { error.textContent = 'Не удалось прочитать список. Проверьте доступ к хранилищу браузера.'; }
}
$('#refresh').onclick = refresh;
window.addEventListener('storage',e=>{
  if (e.key?.startsWith(Wedding.key)) refresh();
});

create.onsubmit = e => {
  e.preventDefault();
  submit(create,async()=>{
    const id = Array.from(crypto.getRandomValues(new Uint8Array(12)), b=>b.toString(16).padStart(2,'0')).join('');
    const entry = Wedding.card({id,greeting:create.elements.greeting.value,guests:lines(create.elements.guests.value)});
    Wedding.write('cards',[entry,...Wedding.invitations()]);
    create.reset();
    inviteOpen(false);
    refresh();
    $('#notice').textContent = 'Приглашение создано.';
  });
};

$('#csv').onclick = () => {
  const sheet = [['Приглашение','Гость','Ответ','Напитки','Время UTC','Ссылка']];
  for (const row of rows()) {
    if (row.path === '/') continue;
    row.guests.forEach((g,i)=>{
      const answer = row.answers?.[i];
      const status = answer ? (answer.yes ? 'Приду' : 'Не смогу') : 'Ещё не ответил';
      sheet.push([row.greeting,g,status,answer?.drinks.join(', ') || '',row.updated || '',base + row.path]);
    });
  }
  const quote = value => '"' + (/^\s*[=+@-]/.test(value) ? "'" : '') + value.replaceAll('"','""') + '"';
  const csv = '\ufeff' + sheet.map(r=>r.map(quote).join(';')).join('\r\n');
  const a = el('a');
  a.download = 'guests.csv';
  a.href = URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),3000);
};

function draft() {
  const event = Wedding.event(config());
  options.querySelector('[role=alert]').textContent = '';
  return event;
}
$('#show').onclick = () => {
  if (!options.reportValidity()) return;
  try {
    Wedding.write('preview',{event:draft(),until:Date.now()+3600000});
    window.open(base+'?view=3#preview','_blank','noopener,noreferrer');
  } catch(err) { options.querySelector('[role=alert]').textContent = err.message; }
};

options.onsubmit = e => {
  e.preventDefault();
  edited();
  submit(options,async()=>{
    const event = draft();
    if (JSON.stringify(event) === JSON.stringify(published.event)) {
      options.querySelector('[role=status]').textContent = 'Эти настройки уже опубликованы.';
      return;
    }
    const changes = Wedding.encode({event,version:published.version});
    window.open('http://127.0.0.1:8722/publish#'+changes,'_blank','noopener,noreferrer');
    options.querySelector('[role=status]').textContent = 'Подтвердите изменения в открывшемся окне. После публикации обновите эту страницу.';
  });
};

if (Intl.supportedValuesOf) {
  for (const zone of Intl.supportedValuesOf('timeZone')) $('#zones').append(el('option',zone));
}
async function load() {
  try {
    published = await Wedding.published();
    populate(published);
    tab(location.hash === '#guests');
    $('#panel').hidden = false;
    if (location.hash === '#dresscode') $('#dresscode').scrollIntoView({behavior:'instant'});
  } catch {
    error.textContent = 'Не удалось загрузить настройки свадьбы. Обновите страницу.';
  }
}
load();
