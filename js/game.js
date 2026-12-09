// Block Puzzle 게임 로직
(() => {
  const { PIECES, normalize } = window.Pieces;
  const PUZZLES = window.PUZZLES;
  // 해 "u5=0020011121,p1=10" → [{ id, cells: [[x,y],...] }] (힌트를 처음 쓸 때 한 번만 풀어 둔다)
  const decodeSolution = str => str.split(',').map(part => {
    const [id, xy] = part.split('=');
    const cells = [];
    for (let i = 0; i < xy.length; i += 2) cells.push([parseInt(xy[i], 36), parseInt(xy[i + 1], 36)]);
    return { id, cells, key: cells.map(c => c.join(',')).sort().join(';') };
  });
  const solutionsOf = pz => pz.decoded || (pz.decoded = pz.solutions.map(decodeSolution));
  const BASE = Object.fromEntries(PIECES.map(p => [p.id, p.cells]));

  // 라운드 안의 블록 순서대로 돌려 쓰는 색
  const PALETTE = ['#e63946', '#2a9d8f', '#f4c430', '#8ecae6', '#ff8fab', '#52b788', '#f77f00', '#b388eb', '#f1faee', '#c1121f', '#a8dadc', '#ffd166'];
  const colorOf = p => PALETTE[p.uid % PALETTE.length];

  // 찬스: 블록 2개를 제자리에 채우고, 시간 +15초, 1칸·2칸 블록을 트레이에 더해준다.
  // 남은 횟수는 닉네임별로 기기에 저장되고, '새 게임'을 시작할 때만 3번으로 충전된다.
  // 한 게임에서 20·30·40라운드에 처음 도달하면 찬스 +1.
  const CHANCES = 3;
  const CHANCE_BONUS_SEC = 15;
  const CHANCE_FILL = 2;
  const CHANCE_GIFT = ['p1', 'p2'];
  const BONUS_ROUNDS = [20, 30, 40];
  const RANK_LIMIT = 15; // 시작 화면 랭킹에 보여 줄 인원

  const $ = id => document.getElementById(id);
  const el = {
    board: $('board'), tray: $('tray'), dragLayer: $('drag-layer'), wrap: $('board-wrap'),
    time: $('hud-time'), timeBox: $('hud-time').parentElement, bar: $('timebar-fill'), plus: $('time-plus'),
    tools: $('piece-tools'), hint: $('btn-hint'), hintCount: $('hint-count'), round: $('hud-round'),
    modal: $('modal'), cheer: $('cheer'),
  };
  const root = document.documentElement.style;

  const state = {
    nickname: '',
    pin: null,       // 닉네임 비밀번호 (온라인 랭킹 기록용, 저장하지 않음)
    roundIdx: 0,
    puzzle: null,
    W: 0, H: 0,
    grid: [],        // null=그림 밖, 0=빈칸, 숫자=블록 uid+1
    empty: 0,        // 남은 빈칸 수 (완성 판정용)
    pieces: [],      // { uid, id, cells, pos: {x,y}|null }
    selected: null,  // uid
    timeLeft: 0, timeLimit: 1,
    timer: null, lastTick: 0, shownSec: -1,
    playing: false,
    cellSize: 36,
    hints: 0,
  };
  let cellEls = [];          // 판 칸 DOM [y][x]
  const trayEls = new Map(); // uid → { el, key }
  let drag = null;           // { p, anchor, pointerId, startX, startY, px, py, moved, fromBoard, ghost }

  // ---------- 모양 변환 (기준 칸을 따라가며 회전/뒤집기) ----------
  function transform(cells, anchor, fn) {
    const raw = cells.map(fn);
    const a = fn(anchor);
    const minX = Math.min(...raw.map(c => c[0])), minY = Math.min(...raw.map(c => c[1]));
    return { cells: normalize(raw), anchor: [a[0] - minX, a[1] - minY] };
  }
  const rotFn = ([x, y]) => [-y, x];
  const rotLeftFn = ([x, y]) => [y, -x];
  const flipFn = ([x, y]) => [-x, y];
  function centerCell(cells) {
    const cx = cells.reduce((s, c) => s + c[0], 0) / cells.length;
    const cy = cells.reduce((s, c) => s + c[1], 0) / cells.length;
    let best = cells[0], bd = Infinity;
    for (const c of cells) { const d = (c[0] - cx) ** 2 + (c[1] - cy) ** 2; if (d < bd) { bd = d; best = c; } }
    return best.slice();
  }
  const bounds = cells => [Math.max(...cells.map(c => c[0])) + 1, Math.max(...cells.map(c => c[1])) + 1];

  // ---------- 화면 ----------
  function show(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  }

  // 온라인 랭킹을 불러오고, 안 되면 이 기기 기록으로 보여 준다
  let rankingReq = 0;
  async function renderRanking(highlight) {
    const req = ++rankingReq;
    const note = $('ranking-note');
    if (!Online.enabled) { drawRanking(Progress.ranking(RANK_LIMIT), highlight); return; }
    if (!$('ranking-body').children.length) $('ranking-body').innerHTML = '<tr><td colspan="3" class="empty">불러오는 중…</td></tr>';
    let list = null;
    try { await Online.flush(); list = await Online.ranking(RANK_LIMIT); } catch {}
    if (req !== rankingReq) return; // 더 새 요청이 있으면 버린다
    note.textContent = list ? '' : '인터넷 연결이 안 돼서 이 기기 기록만 보여요';
    drawRanking(list || Progress.ranking(RANK_LIMIT), highlight);
  }
  function drawRanking(list, highlight) {
    const body = $('ranking-body');
    body.innerHTML = '';
    if (!list.length) { body.innerHTML = '<tr><td colspan="3" class="empty">아직 기록이 없어요</td></tr>'; return; }
    list.forEach((r, i) => {
      const tr = document.createElement('tr');
      if (highlight && r.name === highlight) tr.className = 'me';
      tr.innerHTML = `<td>${i + 1}</td><td></td><td>${r.best >= PUZZLES.length ? r.best + ' 👑' : r.best}</td>`;
      tr.children[1].textContent = r.name;
      body.appendChild(tr);
    });
  }

  function modal(title, text, actions) {
    $('modal-title').textContent = title;
    $('modal-text').textContent = text;
    const box = $('modal-actions');
    box.innerHTML = '';
    for (const [label, fn, primary] of actions) {
      const b = document.createElement('button');
      b.className = 'btn' + (primary ? ' primary' : '');
      b.textContent = label;
      b.onclick = () => { el.modal.classList.add('hidden'); fn(); };
      box.appendChild(b);
    }
    el.modal.classList.remove('hidden');
  }

  // ---------- 게임 흐름 ----------
  // 개발용: index.html?unlock=1 로 열면 모든 라운드 열림
  const DEV_UNLOCK = new URLSearchParams(location.search).has('unlock');

  function enter(name) {
    state.nickname = name;
    $('hud-name').textContent = name;
    $('hud-total').textContent = PUZZLES.length;
    showLevels();
  }

  function showLevels() {
    stopTimer();
    cancelDrag();
    const best = Progress.best(state.nickname);
    const open = DEV_UNLOCK || Host.isOn() ? PUZZLES.length : Math.min(PUZZLES.length, best + 1);
    $('levels-name').textContent = state.nickname;
    $('levels-progress').textContent = Host.isOn() ? '호스트 모드 · 기록 안 남음' : `${best} / ${PUZZLES.length} 클리어`;
    const grid = $('level-grid');
    grid.innerHTML = '';
    PUZZLES.forEach((pz, i) => {
      const b = document.createElement('button');
      const n = i + 1;
      b.className = 'level' + (n <= best ? ' done' : n <= open ? ' open' : ' locked') + (n === best + 1 ? ' next' : '');
      b.disabled = n > open;
      b.innerHTML = n > open ? '<span class="lock" aria-hidden="true"></span>' : `<b>${n}</b>`;
      b.setAttribute('aria-label', n > open ? `${n}라운드 잠김` : `${n}라운드${n <= best ? ' 클리어' : ''}`);
      b.onclick = () => startSession(i);
      grid.appendChild(b);
    });
    show('screen-levels');
  }

  // ----- 찬스 저장 (호스트는 저장하지 않음) -----
  let hostBonus = [];
  function loadChances() {
    if (Host.isOn()) return CHANCES;
    const saved = Progress.chances(state.nickname);
    if (saved !== null) return saved;
    Progress.setChances(state.nickname, CHANCES);
    return CHANCES;
  }
  function saveChances() {
    if (!Host.isOn()) Progress.setChances(state.nickname, state.hints);
  }
  // 새 게임: 같은 닉네임이라도 처음부터. 깬 라운드 기록·찬스·보너스를 모두 초기화하고 1라운드부터
  function newGame() {
    if (Host.isOn()) { hostBonus = []; startSession(0); return; }
    if (Progress.best(state.nickname) === 0) { Progress.reset(state.nickname, CHANCES); startSession(0); return; }
    modal('새 게임을 시작할까요?', '1라운드부터 다시 시작하고 찬스가 3번으로 채워져요. 랭킹 기록은 그대로 남아요.', [
      ['취소', () => {}],
      ['새 게임', () => { Progress.reset(state.nickname, CHANCES); startSession(0); }, true],
    ]);
  }
  // 20·30·40라운드에 (이번 게임에서 처음) 도달하면 찬스 +1
  function grantBonus(round) {
    if (!BONUS_ROUNDS.includes(round)) return false;
    const got = Host.isOn() ? hostBonus : Progress.bonus(state.nickname);
    if (got.includes(round)) return false;
    if (Host.isOn()) hostBonus.push(round);
    else Progress.setBonus(state.nickname, [...got, round]);
    state.hints++;
    saveChances();
    updateHintButton();
    return true;
  }

  function startSession(idx) {
    state.hints = loadChances();
    updateHintButton();
    show('screen-game');
    startRound(idx);
  }

  function startRound(idx, note = '') {
    state.roundIdx = idx;
    const pz = state.puzzle = PUZZLES[idx];
    state.H = pz.art.length;
    state.W = Math.max(...pz.art.map(r => r.length));
    state.grid = pz.art.map(row => Array.from({ length: state.W }, (_, x) => row[x] === '#' ? 0 : null));
    state.empty = pz.area;
    state.pieces = pz.pieces.map((id, uid) => ({ uid, id, cells: normalize(BASE[id]), pos: null }));
    state.selected = null;
    state.timeLimit = state.timeLeft = pz.time;
    el.round.textContent = idx + 1;
    el.board.classList.remove('solved');
    buildBoard();
    buildTray();
    renderTray();   // 트레이를 채운 뒤에 남는 공간을 잰다
    layout();
    updateTime();
    renderAll();
    modal(`라운드 ${idx + 1}`, note, [['시작', beginTimer, true]]);
  }

  function beginTimer() {
    state.playing = true;
    state.lastTick = performance.now();
    clearInterval(state.timer);
    state.timer = setInterval(tick, 100);
    updateTime();
  }
  function stopTimer() {
    state.playing = false;
    clearInterval(state.timer);
    el.tools.classList.add('hidden');
  }
  function tick() {
    const now = performance.now();
    state.timeLeft -= (now - state.lastTick) / 1000;
    state.lastTick = now;
    if (state.timeLeft <= 0) { state.timeLeft = 0; updateTime(); gameOver('시간 초과!'); return; }
    updateTime();
  }
  // 바뀐 것만 DOM에 쓴다
  function updateTime() {
    const ratio = Math.min(1, state.timeLeft / state.timeLimit);
    el.bar.style.transform = `scaleX(${ratio})`;
    const sec = Math.ceil(state.timeLeft);
    if (sec === state.shownSec) return;
    state.shownSec = sec;
    el.time.textContent = sec;
    const warn = ratio < 0.2;
    el.timeBox.classList.toggle('warn', warn);
    el.bar.classList.toggle('warn', warn);
  }

  function roundClear() {
    stopTimer();
    cancelDrag();
    el.board.classList.add('solved');
    const idx = state.roundIdx;
    if (!Host.isOn()) { Progress.clear(state.nickname, idx + 1); Online.submit(state.nickname, state.pin, idx + 1); }
    if (idx + 1 >= PUZZLES.length) {
      Sound.play('win');
      setTimeout(() => modal('모두 완성!', `${PUZZLES.length}라운드를 모두 완성했어요!`, [['라운드 선택', showLevels, true]]), 500);
      return;
    }
    Sound.play('clear');
    // 짧게 축하만 하고 다음 라운드로
    el.cheer.classList.remove('hidden', 'show'); void el.cheer.offsetWidth; el.cheer.classList.add('show');
    setTimeout(() => {
      el.cheer.classList.add('hidden');
      const bonus = grantBonus(idx + 2);
      if (bonus) Sound.play('bonus');
      startRound(idx + 1, bonus ? `${idx + 2}라운드 도달! 찬스 +1` : '');
    }, 1300);
  }

  function gameOver(reason) {
    stopTimer();
    cancelDrag();
    Sound.play('fail');
    modal(reason, Host.isOn() ? '' : '깬 라운드는 기록돼 있어요.', [
      ['라운드 선택', showLevels],
      ['다시 하기', () => startRound(state.roundIdx), true],
    ]);
  }

  function toTitle() {
    stopTimer();
    show('screen-title');
    renderRanking(state.nickname);
  }

  // ---------- 배치 ----------
  function canPlace(cells, ox, oy, ignoreUid) {
    for (const [cx, cy] of cells) {
      const x = ox + cx, y = oy + cy;
      if (y < 0 || y >= state.H || x < 0 || x >= state.W) return false;
      const v = state.grid[y][x];
      if (v === null || (v !== 0 && v !== ignoreUid + 1)) return false;
    }
    return true;
  }
  function place(p, ox, oy) {
    p.pos = { x: ox, y: oy };
    for (const [cx, cy] of p.cells) state.grid[oy + cy][ox + cx] = p.uid + 1;
    state.empty -= p.cells.length;
  }
  function unplace(p) {
    if (!p.pos) return;
    for (const [cx, cy] of p.cells) state.grid[p.pos.y + cy][p.pos.x + cx] = 0;
    state.empty += p.cells.length;
    p.pos = null;
  }

  function afterChange(flash) {
    renderAll(flash);
    if (state.playing && state.empty === 0) roundClear();
  }

  // 선택한 블록을 회전/뒤집기. 판 위에 있으면 제자리에서 바꾸고, 안 맞으면 트레이로 되돌린다.
  function transformSelected(fn) {
    if (!state.playing) return;
    const p = state.pieces[state.selected];
    if (!p) return;
    Sound.play('turn');
    if (!p.pos) {
      p.cells = transform(p.cells, p.cells[0], fn).cells;
      renderTray(); positionTools();
      return;
    }
    const anchor = centerCell(p.cells);
    const ax = p.pos.x + anchor[0], ay = p.pos.y + anchor[1];
    const t = transform(p.cells, anchor, fn);
    unplace(p);
    p.cells = t.cells;
    if (canPlace(p.cells, ax - t.anchor[0], ay - t.anchor[1])) place(p, ax - t.anchor[0], ay - t.anchor[1]);
    afterChange();
  }

  // ---------- 찬스 ----------
  function updateHintButton() {
    el.hintCount.textContent = state.hints;
    el.hint.disabled = state.hints <= 0;
  }

  function useHint() {
    if (!state.playing || state.hints <= 0) return;
    const flash = new Set();
    for (let i = 0; i < CHANCE_FILL; i++) {
      const cells = hintOne();
      if (!cells) break;
      cells.forEach(c => flash.add(c.join(',')));
    }
    state.hints--;
    saveChances();
    updateHintButton();
    // 작은 블록 선물
    for (const id of CHANCE_GIFT) state.pieces.push({ uid: state.pieces.length, id, cells: normalize(BASE[id]), pos: null });
    // 시간 보너스
    state.timeLeft += CHANCE_BONUS_SEC;
    state.timeLimit = Math.max(state.timeLimit, state.timeLeft);
    updateTime();
    el.plus.textContent = `+${CHANCE_BONUS_SEC}초`;
    el.plus.classList.remove('show'); void el.plus.offsetWidth; el.plus.classList.add('show');
    Sound.play('chance');
    state.selected = null;
    renderTray(); layout();   // 트레이가 늘어나도 화면에 맞게
    afterChange(flash);
  }

  // 지금 판과 가장 잘 맞는 해에서 블록 하나를 제자리에 놓고, 놓은 칸들을 돌려준다
  function hintOne() {
    const cellKey = cs => cs.map(c => c.join(',')).sort().join(';');
    const at = p => p.pos && cellKey(p.cells.map(([x, y]) => [p.pos.x + x, p.pos.y + y]));
    // 같은 모양 블록이 여러 개일 수 있다(찬스로 받은 블록)
    const placedRight = s => state.pieces.some(q => q.id === s.id && at(q) === s.key);
    const empty = s => s.cells.filter(([x, y]) => state.grid[y][x] === 0).length;
    const score = sol => sol.reduce((n, s) => n + (placedRight(s) ? 100 : empty(s)), 0);
    const best = solutionsOf(state.puzzle).reduce((a, b) => (score(b) > score(a) ? b : a));
    const todo = best.filter(s => !placedRight(s));
    if (!todo.length) return null;
    // 아직 비어 있는 칸이 많은 자리부터
    const s = todo.reduce((a, b) => (empty(b) > empty(a) ? b : a));
    const same = state.pieces.filter(q => q.id === s.id);
    const p = same.find(q => !q.pos) || same[0];
    unplace(p);
    // 그 자리를 막고 있는 블록은 트레이로
    for (const [x, y] of s.cells) {
      const v = state.grid[y][x];
      if (v) unplace(state.pieces[v - 1]);
    }
    p.cells = normalize(s.cells);
    place(p, Math.min(...s.cells.map(c => c[0])), Math.min(...s.cells.map(c => c[1])));
    return s.cells;
  }

  function resetBoard() {
    if (!state.playing) return;
    state.pieces.forEach(unplace);
    state.selected = null;
    renderAll();
  }

  // ---------- 렌더링 ----------
  // 화면이 스크롤되지 않게: 트레이 블록 크기(--mini)를 큰 것부터 줄여 보며
  // 남는 공간에 판이 충분히 크게 들어가는 조합을 고른다
  function layout() {
    root.setProperty('--cell', '1px'); // 판을 접어 두고 남는 공간을 잰다
    let cell = 10;
    for (const mini of [24, 22, 20, 18, 16, 14, 12, 10]) {
      root.setProperty('--mini', mini + 'px');
      const availW = el.wrap.clientWidth - 16, availH = el.wrap.clientHeight - 16;
      cell = Math.floor(Math.min(64, availW / state.W, availH / state.H));
      if (cell >= Math.max(24, mini * 2)) break;
    }
    state.cellSize = Math.max(10, cell);
    root.setProperty('--cell', state.cellSize + 'px');
  }

  // 판 칸은 라운드마다 한 번만 만들고, 이후엔 클래스·색만 바꾼다
  function buildBoard() {
    el.board.style.gridTemplateColumns = `repeat(${state.W}, var(--cell))`;
    const frag = document.createDocumentFragment();
    cellEls = state.grid.map((row, y) => row.map((v, x) => {
      const d = document.createElement('div');
      d.dataset.x = x; d.dataset.y = y;
      frag.appendChild(d);
      return d;
    }));
    el.board.replaceChildren(frag);
  }
  function renderBoard(flash) {
    for (let y = 0; y < state.H; y++) for (let x = 0; x < state.W; x++) {
      const v = state.grid[y][x], d = cellEls[y][x];
      let cls = 'cell', bg = '';
      if (v !== null) cls += ' target';
      if (v) {
        const p = state.pieces[v - 1];
        cls += ' filled';
        bg = colorOf(p);
        if (state.selected === p.uid) cls += ' selected';
        if (flash && flash.has(x + ',' + y)) cls += ' hinted';
      }
      if (d.className !== cls) d.className = cls;
      if (d.style.background !== bg) d.style.background = bg;
    }
  }

  // 트레이: 블록마다 요소를 재사용하고, 모양이 바뀐 블록만 다시 그린다
  function buildTray() {
    trayEls.clear();
    el.tray.replaceChildren();
  }
  function drawPiece(p, node) {
    const [w, h] = bounds(p.cells);
    node.style.gridTemplateColumns = `repeat(${w}, var(--mini))`;
    const set = new Set(p.cells.map(c => c.join(',')));
    const color = colorOf(p);
    const frag = document.createDocumentFragment();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = document.createElement('div');
      c.className = 'mini';
      if (set.has(x + ',' + y)) { c.className = 'mini on'; c.style.background = color; c.dataset.cx = x; c.dataset.cy = y; }
      frag.appendChild(c);
    }
    node.replaceChildren(frag);
  }
  function renderTray() {
    for (const p of state.pieces) {
      let t = trayEls.get(p.uid);
      if (!t) {
        const node = document.createElement('div');
        node.dataset.uid = p.uid;
        el.tray.appendChild(node);
        t = { el: node, key: '' };
        trayEls.set(p.uid, t);
      }
      const key = p.cells.join(';');
      if (t.key !== key) { drawPiece(p, t.el); t.key = key; }
      const cls = 'tray-piece' + (p.pos ? ' used' : '') + (state.selected === p.uid ? ' selected' : '');
      if (t.el.className !== cls) t.el.className = cls;
    }
  }

  function renderAll(flash) { renderBoard(flash); renderTray(); positionTools(); }

  // 선택한 블록 옆에 돌리기/뒤집기 버튼을 띄운다
  function positionTools() {
    const tools = el.tools;
    const p = state.pieces[state.selected];
    if (!state.playing || !p || (drag && drag.moved)) { tools.classList.add('hidden'); return; }
    let r;
    if (p.pos) {
      const b = el.board.getBoundingClientRect(), cs = state.cellSize;
      const xs = p.cells.map(c => c[0] + p.pos.x), ys = p.cells.map(c => c[1] + p.pos.y);
      r = { left: b.left + Math.min(...xs) * cs, right: b.left + (Math.max(...xs) + 1) * cs,
            top: b.top + Math.min(...ys) * cs, bottom: b.top + (Math.max(...ys) + 1) * cs };
    } else {
      const t = trayEls.get(p.uid);
      if (!t) { tools.classList.add('hidden'); return; }
      r = t.el.getBoundingClientRect();
    }
    tools.classList.remove('hidden');
    const tw = tools.offsetWidth, th = tools.offsetHeight;
    let x, y;
    if (p.pos) {
      // 판 위 블록: 위쪽(자리가 없으면 아래쪽)
      x = (r.left + r.right) / 2 - tw / 2;
      y = r.top - th - 10;
      if (y < 8) y = r.bottom + 10;
    } else {
      // 트레이 블록: 옆쪽(오른쪽, 자리가 없으면 왼쪽) — 위쪽 버튼을 가리지 않게
      y = (r.top + r.bottom) / 2 - th / 2;
      x = r.right + 8;
      if (x + tw > innerWidth - 8) x = r.left - tw - 8;
    }
    tools.style.left = Math.max(8, Math.min(innerWidth - tw - 8, x)) + 'px';
    tools.style.top = Math.max(8, Math.min(innerHeight - th - 8, y)) + 'px';
  }

  // ---------- 드래그 ----------
  function buildGhost() {
    const { p } = drag;
    const [w, h] = bounds(p.cells);
    const g = drag.ghost || document.createElement('div');
    g.className = 'ghost';
    g.style.gridTemplateColumns = `repeat(${w}, var(--cell))`;
    const set = new Set(p.cells.map(c => c.join(',')));
    const color = colorOf(p);
    const frag = document.createDocumentFragment();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = document.createElement('div');
      c.className = 'cell';
      if (set.has(x + ',' + y)) { c.className = 'cell on'; c.style.background = color; }
      frag.appendChild(c);
    }
    g.replaceChildren(frag);
    if (!drag.ghost) { el.dragLayer.appendChild(g); drag.ghost = g; }
    positionGhost();
  }
  function positionGhost() {
    const cs = state.cellSize;
    // transform 으로 옮기면 레이아웃 계산 없이 GPU 에서 움직인다
    drag.ghost.style.transform = `translate3d(${drag.px - (drag.anchor[0] + 0.5) * cs}px, ${drag.py - (drag.anchor[1] + 0.5) * cs}px, 0)`;
  }
  function dropTarget() {
    const r = el.board.getBoundingClientRect();
    const cs = state.cellSize;
    const bx = Math.floor((drag.px - r.left) / cs), by = Math.floor((drag.py - r.top) / cs);
    return { ox: bx - drag.anchor[0], oy: by - drag.anchor[1], inside: drag.px >= r.left && drag.px < r.right && drag.py >= r.top && drag.py < r.bottom };
  }

  function onPointerDown(e) {
    if (!state.playing) return;
    // 끄는 중에 다른 손가락으로 톡 → 돌리기
    if (drag && e.pointerId !== drag.pointerId) {
      if (drag.moved) { e.preventDefault(); rotateDragging(rotFn); }
      return;
    }
    if (drag || e.button > 0 || e.target.closest('#piece-tools')) return;
    let p = null, anchor = null, fromBoard = false;
    const mini = e.target.closest('.mini.on');
    const cell = e.target.closest('.cell.filled');
    const tp = e.target.closest('.tray-piece');
    if (mini) {
      p = state.pieces[+mini.parentElement.dataset.uid];
      anchor = [+mini.dataset.cx, +mini.dataset.cy];
    } else if (cell) {
      p = state.pieces[state.grid[+cell.dataset.y][+cell.dataset.x] - 1];
      anchor = [+cell.dataset.x - p.pos.x, +cell.dataset.y - p.pos.y];
      fromBoard = true;
    } else if (tp) {
      p = state.pieces[+tp.dataset.uid];
      anchor = centerCell(p.cells);
    }
    if (!p) {
      // 빈 곳을 누르면 선택 해제
      if (state.selected !== null && e.target.closest('#board-wrap, #tray')) { state.selected = null; renderAll(); }
      return;
    }
    e.preventDefault();
    drag = { p, anchor, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, px: e.clientX, py: e.clientY, moved: false, fromBoard, ghost: null };
  }

  function onPointerMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    drag.px = e.clientX; drag.py = e.clientY;
    if (drag.moved) { positionGhost(); return; }
    if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 6) return;
    drag.moved = true;
    state.selected = drag.p.uid;
    if (drag.fromBoard) unplace(drag.p);
    renderAll();
    buildGhost();
  }

  function onPointerUp(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const d = drag;
    if (!d.moved) {
      // 탭: 선택하고 도구 버튼 표시. 이미 선택된 블록을 다시 탭하면 바로 돌리기
      drag = null;
      if (state.selected === d.p.uid) transformSelected(rotFn);
      else { state.selected = d.p.uid; renderAll(); }
      return;
    }
    const t = dropTarget();
    if (t.inside && canPlace(d.p.cells, t.ox, t.oy, d.p.uid)) { place(d.p, t.ox, t.oy); Sound.play('place'); }
    cancelDrag();
    afterChange();
  }

  function cancelDrag() {
    if (drag && drag.ghost) drag.ghost.remove();
    drag = null;
  }

  function rotateDragging(fn) {
    if (!drag || !drag.moved) return false;
    const t = transform(drag.p.cells, drag.anchor, fn);
    drag.p.cells = t.cells; drag.anchor = t.anchor;
    Sound.play('turn');
    buildGhost();
    return true;
  }

  // ---------- 이벤트 ----------
  document.addEventListener('pointerdown', onPointerDown);
  document.addEventListener('pointermove', onPointerMove);
  document.addEventListener('pointerup', onPointerUp);
  document.addEventListener('pointercancel', e => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    cancelDrag(); renderAll();
  });
  addEventListener('scroll', positionTools, { passive: true });
  document.addEventListener('contextmenu', e => {
    if (!state.playing || !e.target.closest('#screen-game')) return;
    e.preventDefault();
    if (!rotateDragging(rotFn)) transformSelected(rotFn);
  });
  document.addEventListener('wheel', e => {
    if (drag && drag.moved) { e.preventDefault(); rotateDragging(e.deltaY > 0 ? rotFn : rotLeftFn); }
  }, { passive: false });
  document.addEventListener('keydown', e => {
    if (!state.playing || e.target.tagName === 'INPUT') return;
    const k = e.key.toLowerCase();
    if (k === 'r' || k === 'ㄱ') { if (!rotateDragging(rotFn)) transformSelected(rotFn); }
    else if (k === 'f' || k === 'ㄹ') { if (!rotateDragging(flipFn)) transformSelected(flipFn); }
    else if (k === 'h' || k === 'ㅗ') useHint();
    else if (k === 'escape') { cancelDrag(); state.selected = null; renderAll(); }
  });

  $('tool-right').onclick = () => transformSelected(rotFn);
  $('tool-left').onclick = () => transformSelected(rotLeftFn);
  $('tool-flip').onclick = () => transformSelected(flipFn);
  $('btn-reset').onclick = resetBoard;
  el.hint.onclick = useHint;
  $('btn-quit').onclick = () => {
    if (!state.playing) return;
    stopTimer();
    modal('그만할까요?', '깬 라운드는 기록돼 있어요.', [
      ['계속하기', beginTimer, true],
      ['라운드 선택', showLevels],
    ]);
  };

  // 창 크기가 바뀌면 화면에 다시 맞춘다 (연속 이벤트는 한 프레임에 한 번만)
  let resizeQueued = false;
  addEventListener('resize', () => {
    if (!state.puzzle || resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(() => { resizeQueued = false; layout(); renderAll(); });
  });
  // 웹폰트가 늦게 로드되면 판 크기를 다시 잡는다
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (state.puzzle) { layout(); renderAll(); } });


  // 시작: 닉네임 + 비밀번호 4자리. 처음 쓰는 닉네임이면 그 비밀번호로 만들고,
  // 이미 있는 닉네임이면 비밀번호가 맞아야 들어간다 (다른 사람이 같은 닉네임을 못 쓰게)
  const startError = msg => { $('start-error').textContent = msg; };
  function go(name, pin) {
    state.pin = pin;
    $('pin').value = '';
    startError('');
    try { localStorage.setItem('blukus.nickname', name); } catch {}
    enter(name);
  }
  let checking = false;
  $('start-form').addEventListener('submit', async e => {
    e.preventDefault();
    const name = $('nickname').value.trim(), pin = $('pin').value;
    if (checking) return;
    if (!name) { startError('닉네임을 입력해 주세요'); $('nickname').focus(); return; }
    if (!/^[0-9]{4}$/.test(pin)) { startError('비밀번호는 숫자 4자리예요'); $('pin').focus(); return; }
    if (!Online.enabled) { go(name, pin); return; }
    checking = true;
    startError('확인 중…');
    let res;
    try { res = await Online.claim(name, pin, false); } catch { res = 'offline'; }
    checking = false;
    if (res === 'ok') go(name, pin);
    else if (res === 'absent') {
      startError('');
      modal('처음 쓰는 닉네임이에요', `'${name}' 닉네임을 비밀번호 ${pin}(으)로 만들까요?\n다음에 들어올 때 이 비밀번호가 필요해요.`, [
        ['다시 입력', () => $('pin').focus()],
        ['만들기', async () => {
          let r;
          try { r = await Online.claim(name, pin, true); } catch { r = 'offline'; }
          if (r === 'new' || r === 'ok') go(name, pin);
          else if (r === 'offline') { startError('인터넷 연결을 확인해 주세요'); }
          else startError('방금 다른 사람이 이 닉네임을 만들었어요. 다른 닉네임을 써 주세요');
        }, true],
      ]);
    }
    else if (res === 'wrong') { startError('비밀번호가 달라요. 다른 사람이 쓰는 닉네임일 수도 있어요'); $('pin').select(); }
    else if (res === 'locked') startError('비밀번호를 여러 번 틀렸어요. 1분 뒤에 다시 해 주세요');
    else {
      // 인터넷이 안 되면 일단 플레이. 기록은 연결되면 이 비밀번호로 보낸다
      go(name, pin);
    }
  });
  try { $('nickname').value = localStorage.getItem('blukus.nickname') || ''; } catch {}
  $('btn-home').onclick = toTitle;
  $('btn-new').onclick = newGame;
  renderRanking();

  // 호스트 화면에서 쓰는 기능
  window.Game = {
    refreshTitle: () => renderRanking(state.nickname),
    enterAsHost: () => { state.pin = null; enter('호스트'); },
  };
})();
