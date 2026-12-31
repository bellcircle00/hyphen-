/* app.js — 시작점. JSON을 읽고, 주소의 #이름에 따라 화면을 바꾸고, 기록을 저장한다. */
(function () {
  'use strict';
  const $ = id => document.getElementById(id), KEY = 'hyphen-drill-v2', empty = () => ({ stages: {}, quiz: null, phone: null, pre: null, post: null, asked: false, intro: false, code: Survey.code(), sent: { pre: false, post: false } });
  const App = window.App = { data: {}, state: empty(), $ };
  App.esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  try { Object.assign(App.state, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* 저장소를 못 쓰면 기록 없이 진행 */ }
  for (const k of ['pre', 'post']) App.state[k] = Survey.fix(App.state[k]); delete App.state.light; // 예전의 '가벼운 화면' 기록. 지금은 gfx(화질)와 slow(느린 기기)를 쓴다
  App.save = () => { try { localStorage.setItem(KEY, JSON.stringify(App.state)); } catch (e) { /* 무시 */ } };
  const KEEP = ['calm', 'big', 'two', 'gfx', 'slow', 'view3', 'more']; // 기록을 지워도 남겨 두는 화면 설정
  App.reset = () => { const old = App.state; App.state = empty(); for (const k of KEEP) if (k in old) App.state[k] = old[k]; App.save(); }; // 다음 사람이 화면을 옮기면 시작 전 설문부터 다시 묻는다
  /* 화면 확대 막기(터치 기기). 크기는 css의 touch-action이 막고, 사파리(아이패드, 아이폰)는 자기만의 확대 신호가 있어 따로 막는다. 이미 확대되었으면 막지 않아야 되돌릴 수 있다 */
  if (matchMedia('(any-pointer:coarse)').matches) {
    const view = window.visualViewport, big = () => !!view && view.scale > 1.02, mark = () => document.documentElement.classList.toggle('zoomed', big());
    if (view) { view.addEventListener('resize', mark); mark(); }
    for (const e of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(e, x => { if (!big()) x.preventDefault(); }, { passive: false });
  }
  /** 이 기기에서 여러 사람이 답한 설문을 이름 없이 모아 둔 목록. 어디로도 보내지 않는다 */
  App.log = { key: 'hyphen-drill-log', get() { try { return JSON.parse(localStorage.getItem(this.key) || '[]'); } catch (e) { return []; } }, set(v) { try { localStorage.setItem(this.key, JSON.stringify(v)); return true; } catch (e) { return false; } } };

  /* ── 출처: 모두 data/sources.json에 있고, 다른 곳은 id로 가리킨다. 'class:38'은 강의자료 38쪽이다 ── */
  App.source = ref => { const [id, at] = ref.split(':'), s = App.data.sources.list.find(x => x.id === id); if (!s) throw new Error('sources.json에 없는 출처: ' + ref); return { ...s, at }; };
  /** 화면의 출처 줄. 같은 기관끼리 묶어 짧게 적고, 누르면 원문이 열린다. 자료의 전체 이름과 확인한 날짜는 '출처 모음'(#sources)에 있다 */
  App.cites = refs => {
    const G = new Map(); for (const r of [].concat(refs)) { const s = App.source(r), list = G.get(s.short) || []; list.push(s.url ? `<a href="${App.esc(s.url)}" target="_blank" rel="noopener" title="${App.esc(s.title)}">${App.esc(s.topic)}</a>` : App.esc(s.at)); G.set(s.short, list); }
    return [...G].map(([who, list]) => who === '수업' ? `수업에서 배운 내용(강의자료 ${list.join(', ')}쪽)` : `${App.esc(who)}(${list.join(', ')})`).join(', ');
  };
  /** 항목 옆에 적는 아주 짧은 출처: 기관 이름이나 '수업자료 39쪽' */
  App.from = ref => { const s = App.source(ref); return s.url ? s.short : `수업자료 ${s.at}쪽`; };
  /** 행동요령 문구와 출처 */
  App.quote = key => {
    const a = App.data.actions.actions[key];
    return `<blockquote>${App.esc(a.text)}<cite>출처: ${App.cites(a.source)}</cite></blockquote>`;
  };
  /** 용어 옆의 물음표 단추. data/terms.json의 이름을 준다 */
  App.term = (key, label) => `<button type="button" class="term" data-term="${key}">${App.esc(label || App.data.terms[key].name)}<i aria-hidden="true">?</i><span class="sr"> 뜻 보기</span></button>`;
  /** 접어 두는 깊은 내용. 기본 화면은 쉬운 말로 쓰고, 식·숫자의 뜻·전문용어는 이 안에 넣는다 */
  App.deep = html => `<details class="fold deep"><summary><span>더 자세히</span></summary><div>${html}</div></details>`;
  /** 받은 양(µSv)의 추가 암 위험(대략적인 추정)을 평생 암에 걸릴 확률과 나란히 보여 준다. 값과 출처는 data/doses.json의 risk */
  App.riskNote = () => { const r = App.data.doses.risk; return `<p class="sub">${App.esc(r.note)} 출처: ${App.cites(r.source)}</p>`; };
  App.risk = uSv => { const r = App.data.doses.risk; return `<details class="fold risk"><summary><span>추가 암 위험은 ${Dose.percent(Dose.risk(uSv, r.perSv))}(대략적인 추정). 평생 암에 걸릴 확률은 남자 ${r.life.men}%, 여자 ${r.life.women}%</span></summary>${App.riskNote()}</details>`; };

  /* ── 3D 파일은 훈련을 시작할 때 처음 불러온다. 그래서 첫 화면과 배우기 화면은 가볍게 열린다 ── */
  const script = src => new Promise((ok, no) => { const e = document.createElement('script'); e.src = src; e.onload = ok; e.onerror = () => { e.remove(); no(new Error(src)); }; document.head.append(e); });
  let ready = null;
  App.need3D = () => ready = ready || (async () => {
    if (!window.THREE) await script('lib/three.min.js');
    for (const f of ['photos', 'shade', 'people', 'crowd', 'crisis', 'world']) if (!window[f[0].toUpperCase() + f.slice(1)]) await script('js/' + f + '.js');
    await Promise.all([People.load(), Photos.load()]);
  })().catch(e => { ready = null; throw e; });

  /* ── 화면 전환 ── */
  const PAGES = ['learn', 'wind', 'phone', 'quiz', 'record', 'sources'];
  function route() {
    Intro.hide(); Hud.hide(); const [name, sub] = (location.hash.slice(1) || 'home').replace(/[^a-z-]/g, '').split('-'), page = PAGES.includes(name);
    $('visor').hidden = !!page; $('page').hidden = !page; document.body.style.overflow = page ? '' : 'hidden';
    if (page) { Game.pause(true); document.querySelectorAll('nav a').forEach(a => { const on = a.hash === '#' + name; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); Pages[name](sub); scrollTo(0, 0); }
    else { Game.pause(false); Game.home(); }
    if (!App.state.asked && $('ask').hidden) first();
  }
  App.go = h => { if (location.hash === '#' + h) route(); else location.hash = h; };

  App.save(); Survey.listen(); // 처음 들어왔을 때 만든 익명 참여번호를 저장해 둔다
  /* ── 시작 전 설문: 어느 화면으로 들어왔든 가장 먼저 한 번 묻는다. 배운 뒤에 묻면 비교가 되지 않기 때문이다 ── */
  function first() {
    const d = App.data.quiz.survey, box = $('ask'), behind = [$('visor'), $('page')];
    const close = () => { App.state.asked = true; App.save(); box.hidden = true; box.innerHTML = ''; behind.forEach(e => e.inert = false); };
    const n = Survey.fields(d, 'pre').length - 1;
    box.innerHTML = `<div class="glass" role="dialog" aria-modal="true" aria-labelledby="askT" tabindex="-1"><h2 id="askT">시작 전 설문</h2><p>${n}번만 고르면 끝나요. 마친 뒤에 같은 것을 다시 물어, 무엇이 달라졌는지 보여 드려요.</p>${Survey.notice(d, 'pre')}${Survey.form(d, 'pre')}<div class="row"><button class="main" id="aOk">답하고 시작</button><button class="pill" id="aSkip">건너뛰기</button></div><p class="sub" id="aErr" role="alert"></p></div>`;
    box.hidden = false; behind.forEach(e => e.inert = true); box.scrollTop = 0; box.firstChild.focus({ preventScroll: true });
    $('aSkip').onclick = close; $('aOk').onclick = () => {
      const v = Survey.read(d, 'pre'); if (!v) { $('aErr').textContent = '아직 고르지 않은 문항이 있어요.'; return; }
      App.state.pre = v; App.state.asked = true; App.save(); const send = Survey.send(d, 'pre'); if (!send) return close();
      // 폼이 이어져 있으면 보내기 화면을 한 번 더 보인다. 답은 이미 저장했으므로 새 창에 다녀와도 남아 있다
      box.innerHTML = `<div class="glass" role="dialog" aria-modal="true" aria-labelledby="askT" tabindex="-1"><h2 id="askT">답해 주셔서 고마워요</h2>${send}<div class="row"><button class="pill" id="aGo">훈련 시작하기</button></div></div>`; box.scrollTop = 0; box.firstChild.focus({ preventScroll: true }); $('aGo').onclick = close;
    };
  }

  async function start() {
    try {
      const names = ['site', 'levels', 'scenario', 'actions', 'doses', 'terms', 'quiz', 'learn', 'intro', 'sources'];
      const got = await Promise.all(names.map(n => fetch('data/' + n + '.json').then(r => { if (!r.ok) throw new Error(n); return r.json(); })));
      names.forEach((n, i) => App.data[n] = got[i]);
    } catch (e) {
      $('home').hidden = true; $('load').innerHTML = location.protocol === 'file:'
        ? '<p style="padding:30px;max-width:34em">파일을 더블클릭해서 열면 브라우저가 data 폴더를 읽지 못해요. VS Code의 Live Server로 열거나, 이 폴더에서 <b>python -m http.server</b>를 실행한 뒤 <b>localhost:8000</b>으로 접속하세요.</p>'
        : '<p style="padding:30px">데이터를 불러오지 못했어요. 새로고침해 주세요.</p>';
      return;
    }
    // 물음표 단추를 누르면 용어 풀이 창이 열린다
    document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-term]'); if (!b) return; const t = App.data.terms[b.dataset.term]; $('termT').textContent = t.name; $('termP').textContent = t.text; $('termM').hidden = !t.more; $('termM').open = false; $('termM').lastElementChild.textContent = t.more || ''; $('termS').innerHTML = t.source ? '출처: ' + App.cites(t.source) : ''; $('term').showModal(); });
    $('term').addEventListener('click', e => { if (e.target === $('term') || e.target.closest('button')) $('term').close(); });
    Intro.init(); Game.init(); addEventListener('hashchange', route); route();
  }
  addEventListener('DOMContentLoaded', start);
})();
