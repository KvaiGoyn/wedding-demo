'use strict';

const $ = selector => document.querySelector(selector);
const state = JSON.parse($('#data').textContent);
const info = state.event;
const node = (tag, text, className) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  return el;
};

function showText(selector, text) {
  const el = $(selector);
  el.textContent = text;
  el.hidden = !text;
}

function formatDate(iso) {
  return new Intl.DateTimeFormat('ru-RU', {day:'numeric', month:'long', year:'numeric', timeZone:'UTC'})
    .format(new Date(iso + 'T00:00:00Z')).replace(/ г\.$/, '');
}

function until(iso, zone, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone:zone, year:'numeric', month:'2-digit', day:'2-digit'})
    .formatToParts(now);
  const values = Object.fromEntries(parts.map(p => [p.type, p.value]));
  const today = Date.parse([values.year, values.month, values.day].join('-') + 'T00:00:00Z');
  const days = Math.round((Date.parse(iso + 'T00:00:00Z') - today) / 86400000);
  if (days < 0) return '';
  if (!days) return 'Сегодня';
  const unit = {one:'день', few:'дня', many:'дней'}[new Intl.PluralRules('ru').select(days)];
  return 'Через ' + days + ' ' + unit;
}

function details() {
  showText('#hello', state.greeting);
  $('#opening').classList.toggle('long-title', state.greeting.length > 38);
  $('#wishes').hidden = !info.wishes;
  $('#time').textContent = info.time;
  $('#weddingDate').textContent = info.date ? formatDate(info.date) : 'Начало';
  if (info.date) {
    const refresh = () => showText('#countdown', until(info.date, info.zone));
    refresh();
    setInterval(refresh, 30000);
    window.addEventListener('pageshow', refresh);
  }
  if (info.agenda.length) {
    $('#agenda').hidden = false;
    for (const part of info.agenda) {
      const row = node('p');
      row.append(node('time', part.time), node('span', part.name));
      $('#agenda').append(row);
    }
  }
  for (const key of ['venue','address','hint','dress']) showText('#' + key, info[key]);
  const missing = [];
  if (!info.date) missing.push('дату');
  if (!info.address && !info.route) missing.push('адрес');
  if (missing.length) showText('#pending', 'Чуть позже мы сообщим ' + missing.join(' и ') + '.');
  if (info.route) {
    $('#route').href = info.route;
    $('#route').hidden = false;
  }
  if (info.palette.length || info.dress) {
    $('#dresscode').hidden = false;
    for (const color of info.palette) {
      const item = node('li');
      const swatch = node('span');
      swatch.style.backgroundColor = color.hex;
      item.append(swatch, color.name);
      $('#palette').append(item);
    }
  }
  if (info.deadline) showText('#deadline','Ждём ответ до ' + formatDate(info.deadline) + '.');
}

function setupFilm() {
  const film = $('#film');
  const opening = $('#opening');
  const audio = $('#audio');
  const playback = $('#playback');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let started = false;
  let autoAdvance = !reduce.matches && !location.hash && !state.answers;
  let resume = !reduce.matches;
  let visible = false;
  let timer;

  function stay() {
    autoAdvance = false;
    clearTimeout(timer);
  }
  const setIcon = (button, icon, label) => {
    button.setAttribute('aria-label', label);
    button.querySelector('use').setAttribute('href', '#' + icon);
  };
  function update() {
    const playing = !film.paused && !film.ended;
    audio.hidden = !started || film.ended || !!film.error;
    playback.hidden = !!film.error;
    playback.classList.toggle('center', !playing && !film.ended);
    opening.classList.toggle('playing', playing);
    opening.classList.toggle('started', started);
    if (film.ended) setIcon(playback,'replay','Смотреть ещё раз');
    else if (playing) setIcon(playback,'pause','Поставить на паузу');
    else setIcon(playback,'play',started ? 'Продолжить просмотр' : 'Воспроизвести приглашение');
    const label = film.muted ? 'Включить звук' : 'Выключить звук';
    setIcon(audio,film.muted ? 'silent' : 'sound', label);
  }
  function failed() {
    $('#filmError').hidden = false;
    audio.hidden = playback.hidden = true;
    opening.classList.add('failed');
    stay();
  }
  function play() {
    if (film.error) return failed();
    if (film.ended) film.currentTime = 0;
    if (!started) film.muted = false;
    const attempt = film.play();
    update();
    attempt.catch(err => {
      if (err.name === 'NotSupportedError') failed();
      else update();
    });
  }
  function advance() {
    if (autoAdvance && !document.hidden && film.ended && window.scrollY < 3 && !reduce.matches) {
      $('#details').scrollIntoView({behavior:'smooth', block:'start'});
    }
    stay();
  }
  film.onplaying = () => {
    started = true;
    update();
    if (document.hidden || !visible) sync();
  };
  film.onpause = update;
  film.onvolumechange = update;
  film.onended = () => {
    update();
    if (autoAdvance) timer = setTimeout(advance, 1500);
  };
  film.onerror = failed;
  playback.onclick = () => {
    if (started) stay();
    resume = false;
    if (film.paused || film.ended) play();
    else film.pause();
  };
  audio.onclick = () => { film.muted = !film.muted; };
  $('#down').onclick = stay;
  window.addEventListener('scroll', () => { if (window.scrollY > 2) stay(); }, {passive:true});
  for (const event of ['wheel','touchmove','keydown']) {
    window.addEventListener(event, stay, {passive:true, once:true});
  }
  function sync() {
    if (film.error) return failed();
    if (visible && !document.hidden) {
      if (resume) {
        resume = false;
        play();
      }
    } else if (!film.paused && !film.ended) {
      resume = true;
      film.pause();
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stay();
    sync();
  });
  // Keep the manual control available on older in-app browsers.
  if (!('IntersectionObserver' in window)) {
    visible = true;
    resume = false;
    update();
    if (film.error) failed();
    return;
  }
  const observer = new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= .4;
    sync();
  }, {threshold:[0,.4]});
  observer.observe(opening);
  update();
  if (film.error) failed();
}

const form = $('#form');
const controls = [];
function choice(group, value, text, checked) {
  const label = node('label', '', 'choice');
  const input = node('input');
  input.type = 'radio';
  input.name = group;
  input.value = value;
  input.checked = checked;
  label.append(input, node('span', text));
  return label;
}

function person(name, i, saved) {
  const field = node('fieldset');
  const attendance = node('div', '', 'options');
  const attendanceName = 'going' + i;
  const drinks = node('div', '', 'drink');
  const error = node('p');
  error.role = 'alert';
  error.id = 'error' + i;
  field.setAttribute('aria-describedby', error.id);
  const heading = node('legend', name);
  field.append(heading, attendance, drinks, error);
  attendance.append(choice(attendanceName, 'yes', 'Я приду', saved?.yes === true),
                    choice(attendanceName, 'no', 'Не смогу', saved?.yes === false));
  const label = node('label', 'Что будете пить? Если коктейли, то какие?');
  const note = node('textarea');
  note.id = note.name = 'drink' + i;
  label.htmlFor = note.id;
  note.rows = 2;
  note.maxLength = state.drinkLimit;
  note.placeholder = 'Например, мохито, белое вино или «без алкоголя»';
  note.value = saved?.drinks.join(', ') || '';
  note.setAttribute('aria-describedby', error.id);
  drinks.append(label, note);
  const going = () => attendance.querySelector('input:checked')?.value;
  function refresh() {
    drinks.hidden = going() !== 'yes';
    note.required = !drinks.hidden;
    note.disabled = drinks.hidden;
    if (drinks.hidden) note.value = '';
    error.textContent = '';
    note.removeAttribute('aria-invalid');
  }
  attendance.onchange = () => {
    refresh();
    if (!drinks.hidden && note.getBoundingClientRect().bottom > window.innerHeight - 18) {
      note.scrollIntoView({block:'nearest'});
    }
  };
  note.oninput = () => {
    error.textContent = '';
    note.removeAttribute('aria-invalid');
  };
  refresh();
  $('#people').append(field);
  return () => {
    const status = going();
    const yes = status === 'yes';
    const value = note.value.trim();
    let invalid = null;
    if (!status) {
      error.textContent = 'Выберите, сможете ли прийти.';
      invalid = attendance.querySelector('input');
    } else if (yes && !value) {
      error.textContent = 'Напишите, что будете пить, или укажите «без алкоголя».';
      note.setAttribute('aria-invalid', 'true');
      invalid = note;
    }
    return {answer:{yes, drinks:yes ? [value] : []}, invalid};
  };
}

function drawForm(editing) {
  $('#saved').hidden = editing;
  form.hidden = !editing;
  $('#cancel').hidden = !state.answers;
  $('#reply').setAttribute('aria-labelledby', editing ? 'answerTitle' : 'thanks');
  $('#answerTitle').hidden = !editing;
  $('#deadline').hidden = !editing || !info.deadline;
  if (editing) {
    $('#people').replaceChildren();
    const longest = Math.max(...state.guests.map(name => name.length));
    $('#people').classList.toggle('stacked', longest > 9);
    $('#people').classList.toggle('stack-small', longest > 7);
    controls.length = 0;
    state.guests.forEach((g,i) => controls.push(person(g,i,state.answers?.[i])));
    $('#submit span').textContent = state.answers ? 'Применить изменения' : 'Проверить ответ';
    return;
  }
  $('#people').replaceChildren();
  $('#summary').replaceChildren();
  state.answers.forEach((a,i) => {
    const row = node('div', '', 'result');
    row.append(node('h4',state.guests[i]),node('p',a.yes ? 'Приду · ' + a.drinks.join(', ') : 'Не смогу'));
    $('#summary').append(row);
  });
}

$('#edit').onclick = () => {
  drawForm(true);
  form.querySelector('input:checked').focus();
};
$('#cancel').onclick = () => {
  drawForm(false);
  $('#edit').focus();
};
// Demo answers stay in this page until it is reloaded.
form.onsubmit = ev => {
  ev.preventDefault();
  const results = controls.map(read => read());
  const firstError = results.find(r => r.invalid);
  if (firstError) {
    firstError.invalid.focus();
    return;
  }
  state.answers = results.map(r => r.answer);
  drawForm(false);
  $('#thanks').focus({preventScroll:true});
  $('#reply').scrollIntoView({block:'nearest'});
};
details();
setupFilm();
drawForm(true);
