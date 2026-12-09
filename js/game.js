// BLUKUS 게임 로직
(() => {
  const { PIECES, normalize } = window.Pieces;
  const PUZZLES = window.PUZZLES;
  // 크리스마스 색 (라운드 안의 블록 순서대로 돌려 쓴다)
  const PALETTE = ['#e63946', '#2a9d8f', '#f4c430', '#8ecae6', '#ff8fab', '#52b788', '#f77f00', '#b388eb', '#f1faee', '#c1121f', '#a8dadc', '#ffd166'];
  const colorOf = p => PALETTE[p.uid % PALETTE.length];

  // 찬스: 블록 2개를 제자리에 채우고, 시간 +15초, 1칸·2칸 블록을 트레이에 더해준다.
  // 남은 횟수는 닉네임별로 기기에 저장되고, '새 게임'을 시작할 때만 3번으로 충전된다.
  const CHANCES = 3;
  const CHANCE_BONUS_SEC = 15;
  const CHANCE_FILL = 2;              // 채워주는 블록 수
  const CHANCE_GIFT = ['p1', 'p2'];   // 더해주는 블록
  const $ = id => document.getElementById(id);
  const boardEl = $('board'), trayEl = $('tray'), dragLayer = $('drag-layer');

  const state = {
    nickname: '',
    roundIdx: 0,
    puzzle: null,
    W: 0, H: 0,
    grid: [],        // null=그림 밖, 0=빈칸, 숫자=블록 인스턴스 번호
    pieces: [],      // { uid, id, cells, pos: {x,y}|null }
    selected: null,  // uid
    timeLeft: 0,
    timer: null,
    lastTick: 0,
    playing: false,
    cellSize: 36,
    hints: 0,
    flash: null,     // 힌트로 놓인 칸 강조용 Set
    BASE: Object.fromEntries(PIECES.map(p => [p.id, p.cells])),
  };

  // ---------- 모양 변환 (기준 칸을 따라가며 회전/뒤집기) ----------
  function transform(cells, anchor, fn) {
    const raw = cells.map(fn);
    const a = fn(anchor);
    const minX = Math.min(...raw.map(c => c[0])), minY = Math.min(...raw.map(c => c[1]));
    return { cells: normalize(raw), anchor: [a[0] - minX, a[1] - minY] };
  }
  const rotFn = ([x, y]) => [-y, x];
  const flipFn = ([x, y]) => [-x, y];
  function centerCell(cells) {
    const cx = cells.reduce((s, c) => s + c[0], 0) / cells.length;
    const cy = cells.reduce((s, c) => s + c[1], 0) / cells.length;
    let best = cells[0], bd = Infinity;
    for (const c of cells) { const d = (c[0] - cx) ** 2 + (c[1] - cy) ** 2; if (d < bd) { bd = d; best = c; } }
    return best.slice();
  }

  // ---------- 화면 전환 ----------
  function show(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.toggle('active', s.id === id));
  }

  function renderRanking(highlight) {
    const list = Progress.ranking(10);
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
    actions.forEach(([label, fn, primary]) => {
      const b = document.createElement('button');
      b.className = 'btn' + (primary ? ' primary' : '');
      b.textContent = label;
      b.onclick = () => { $('modal').classList.add('hidden'); fn(); };
      box.appendChild(b);
    });
    $('modal').classList.remove('hidden');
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

  // ---------- 라운드 선택 ----------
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

  // 저장된 남은 찬스를 이어 쓴다 (처음 들어온 닉네임은 3번, 호스트는 저장 안 함)
  function loadChances() {
    if (Host.isOn()) return CHANCES;
    const saved = Progress.chances(state.nickname);
    if (saved !== null) return saved;
    Progress.setChances(state.nickname, CHANCES);
    return CHANCES;
  }
  // 새 게임: 찬스를 3번으로 충전하고 1라운드부터
  function newGame() {
    if (!Host.isOn()) Progress.setChances(state.nickname, CHANCES);
    startSession(0);
  }
  function saveChances() {
    if (!Host.isOn()) Progress.setChances(state.nickname, state.hints);
  }

  // 고른 라운드부터 도전 시작 (힌트 3번 지급)
  function startSession(idx) {
    state.hints = loadChances();
    updateHintButton();
    show('screen-game');
    startRound(idx);
  }

  function startRound(idx) {
    state.roundIdx = idx;
    const pz = state.puzzle = PUZZLES[idx];
    state.H = pz.art.length;
    state.W = Math.max(...pz.art.map(r => r.length));
    state.grid = pz.art.map(row => Array.from({ length: state.W }, (_, x) => row[x] === '#' ? 0 : null));
    // 필요한 블록 + 여분 블록
    state.pieces = pz.pieces.map((id, uid) => ({ uid, id, cells: normalize(state.BASE[id]), pos: null }));
    state.selected = null;
    state.timeLimit = pz.time;
    state.timeLeft = state.timeLimit;
    $('hud-round').textContent = idx + 1;
    boardEl.classList.remove('solved');
    renderTray();
    layout();
    renderAll();
    modal(`라운드 ${idx + 1}`, '', [['시작', beginTimer, true]]);
  }

  function beginTimer() {
    state.playing = true;
    state.lastTick = performance.now();
    clearInterval(state.timer);
    state.timer = setInterval(tick, 100);
    updateTime();
  }
  function stopTimer() { state.playing = false; clearInterval(state.timer); $('piece-tools').classList.add('hidden'); }

  function tick() {
    const now = performance.now();
    state.timeLeft -= (now - state.lastTick) / 1000;
    state.lastTick = now;
    if (state.timeLeft <= 0) { state.timeLeft = 0; updateTime(); gameOver('시간 초과!'); return; }
    updateTime();
  }
  function updateTime() {
    const t = Math.ceil(state.timeLeft);
    const ratio = state.timeLeft / state.timeLimit;
    $('hud-time').textContent = t;
    $('hud-time').parentElement.classList.toggle('warn', ratio < 0.2);
    $('timebar-fill').style.width = (ratio * 100) + '%';
    $('timebar-fill').classList.toggle('warn', ratio < 0.2);
  }

  function roundClear() {
    stopTimer();
    cancelDrag();
    boardEl.classList.add('solved');
    const idx = state.roundIdx;
    if (!Host.isOn()) Progress.clear(state.nickname, idx + 1);
    if (idx + 1 >= PUZZLES.length) {
      setTimeout(() => modal('모두 완성!', `${PUZZLES.length}라운드를 모두 완성했어요!`, [['라운드 선택', showLevels, true]]), 500);
      return;
    }
    // 짧게 축하만 하고 다음 라운드로
    const cheer = $('cheer');
    cheer.classList.remove('hidden', 'show'); void cheer.offsetWidth; cheer.classList.add('show');
    setTimeout(() => { cheer.classList.add('hidden'); startRound(idx + 1); }, 1300);
  }

  function gameOver(reason) {
    stopTimer();
    cancelDrag();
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
      if (v === null) return false;
      if (v !== 0 && v !== ignoreUid + 1) return false;
    }
    return true;
  }
  function place(p, ox, oy) {
    p.pos = { x: ox, y: oy };
    for (const [cx, cy] of p.cells) state.grid[oy + cy][ox + cx] = p.uid + 1;
  }
  function unplace(p) {
    if (!p.pos) return;
    for (const [cx, cy] of p.cells) state.grid[p.pos.y + cy][p.pos.x + cx] = 0;
    p.pos = null;
  }
  function isSolved() { return state.grid.every(row => row.every(v => v !== 0)); }

  function afterChange() {
    renderAll();
    if (state.playing && isSolved()) roundClear();
  }

  // 선택한 블록을 회전/뒤집기. 판 위에 있으면 제자리에서 바꾸고, 안 맞으면 트레이로 되돌린다.
  function transformSelected(fn) {
    if (!state.playing) return;
    const p = state.pieces.find(q => q.uid === state.selected);
    if (!p) return;
    if (!p.pos) {
      p.cells = transform(p.cells, p.cells[0], fn).cells;
      renderTray(); positionTools();
      return;
    }
    const anchor = centerCell(p.cells);
    const abs = [p.pos.x + anchor[0], p.pos.y + anchor[1]];
    const t = transform(p.cells, anchor, fn);
    unplace(p);
    p.cells = t.cells;
    const ox = abs[0] - t.anchor[0], oy = abs[1] - t.anchor[1];
    if (canPlace(p.cells, ox, oy)) place(p, ox, oy);
    afterChange();
  }

  // ---------- 힌트 ----------
  function updateHintButton() {
    $('hint-count').textContent = state.hints;
    $('btn-hint').disabled = state.hints <= 0;
  }

  // 라운드에 따라 한 번에 채워주는 블록 수: 1~10 → 1개, 11~20 → 2개, 21~30 → 3개

  function useHint() {
    if (!state.playing || state.hints <= 0) return;
    const flash = new Set();
    for (let i = 0; i < CHANCE_FILL; i++) {
      const cells = hintOne();
      if (!cells) break;
      cells.forEach(c => flash.add(c.join(',')));
    }
    state.hints--;
    // 작은 블록 선물
    for (const id of CHANCE_GIFT) {
      state.pieces.push({ uid: state.pieces.length, id, cells: normalize(state.BASE[id]), pos: null, gift: true });
    }
    saveChances();
    // 시간 보너스
    state.timeLeft += CHANCE_BONUS_SEC;
    state.timeLimit = Math.max(state.timeLimit, state.timeLeft);
    updateTime();
    const plus = $('time-plus');
    plus.textContent = `+${CHANCE_BONUS_SEC}초`;
    plus.classList.remove('show'); void plus.offsetWidth; plus.classList.add('show');
    updateHintButton();
    state.selected = null;
    state.flash = flash;
    renderTray(); layout();   // 트레이가 늘어나도 화면에 맞게
    afterChange();
    state.flash = null;
  }

  // 지금 판과 가장 잘 맞는 해에서 블록 하나를 제자리에 놓고, 놓은 칸들을 돌려준다
  function hintOne() {
    const cellKey = cs => cs.map(c => c.join(',')).sort().join(';');
    const at = p => p.pos && cellKey(p.cells.map(([x, y]) => [p.pos.x + x, p.pos.y + y]));
    // 같은 모양 블록이 여러 개일 수 있다(찬스로 받은 블록)
    const placedRight = s => state.pieces.some(q => q.id === s.id && at(q) === cellKey(s.cells));
    // 지금 판과 가장 잘 맞는 해를 골라 그 해 기준으로 알려준다
    const empty = s => s.cells.filter(([x, y]) => state.grid[y][x] === 0).length;
    const score = sol => sol.filter(placedRight).length * 100 + sol.filter(s => !placedRight(s)).reduce((n, s) => n + empty(s), 0);
    const best = state.puzzle.solutions.slice().sort((a, b) => score(b) - score(a))[0];
    const todo = best.filter(s => !placedRight(s));
    if (!todo.length) return null;
    // 아직 비어 있는 칸이 많은 자리부터 알려준다
    todo.sort((a, b) => empty(b) - empty(a));
    const s = todo[0];
    const same = state.pieces.filter(q => q.id === s.id);
    const p = same.find(q => !q.pos) || same[0];
    unplace(p);
    // 그 자리를 막고 있는 블록은 트레이로 돌려보낸다
    for (const [x, y] of s.cells) {
      const v = state.grid[y][x];
      if (v) unplace(state.pieces[v - 1]);
    }
    const minX = Math.min(...s.cells.map(c => c[0])), minY = Math.min(...s.cells.map(c => c[1]));
    p.cells = normalize(s.cells);
    place(p, minX, minY);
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
    const root = document.documentElement.style;
    const wrap = $('board-wrap');
    root.setProperty('--cell', '1px'); // 판을 접어 두고 남는 공간을 잰다
    let pick = null;
    for (const mini of [24, 22, 20, 18, 16, 14, 12, 10]) {
      root.setProperty('--mini', mini + 'px');
      const availW = wrap.clientWidth - 16, availH = wrap.clientHeight - 16;
      const cell = Math.floor(Math.min(64, availW / state.W, availH / state.H));
      pick = { mini, cell };
      if (cell >= Math.max(24, mini * 2)) break;
    }
    state.cellSize = Math.max(10, pick.cell);
    root.setProperty('--cell', state.cellSize + 'px');
  }


  function renderAll() { renderBoard(); renderTray(); positionTools(); }

  // 선택한 블록 옆에 돌리기/뒤집기 버튼을 띄운다
  function positionTools() {
    const tools = $('piece-tools');
    const p = state.pieces.find(q => q.uid === state.selected);
    if (!state.playing || !p || (drag && drag.moved)) { tools.classList.add('hidden'); return; }
    let r;
    if (p.pos) {
      const b = boardEl.getBoundingClientRect(), cs = state.cellSize;
      const xs = p.cells.map(c => c[0] + p.pos.x), ys = p.cells.map(c => c[1] + p.pos.y);
      r = { left: b.left + Math.min(...xs) * cs, right: b.left + (Math.max(...xs) + 1) * cs,
            top: b.top + Math.min(...ys) * cs, bottom: b.top + (Math.max(...ys) + 1) * cs };
    } else {
      const el = trayEl.querySelector(`.tray-piece[data-uid="${p.uid}"]`);
      if (!el) { tools.classList.add('hidden'); return; }
      r = el.getBoundingClientRect();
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
    x = Math.max(8, Math.min(innerWidth - tw - 8, x));
    y = Math.max(8, Math.min(innerHeight - th - 8, y));
    tools.style.left = x + 'px';
    tools.style.top = y + 'px';
  }

  function renderBoard() {
    boardEl.style.gridTemplateColumns = `repeat(${state.W}, var(--cell))`;
    boardEl.innerHTML = '';
    const sel = state.pieces.find(q => q.uid === state.selected);
    for (let y = 0; y < state.H; y++) for (let x = 0; x < state.W; x++) {
      const d = document.createElement('div');
      d.className = 'cell';
      d.dataset.x = x; d.dataset.y = y;
      const v = state.grid[y][x];
      if (v !== null) d.classList.add('target');
      if (v) {
        const p = state.pieces[v - 1];
        d.classList.add('filled');
        d.style.background = colorOf(p);
        if (sel && sel.uid === p.uid) d.classList.add('selected');
        if (state.flash && state.flash.has(x + ',' + y)) d.classList.add('hinted');
      }
      boardEl.appendChild(d);
    }
  }

  function renderTray() {
    trayEl.innerHTML = '';
    for (const p of state.pieces) {
      const w = Math.max(...p.cells.map(c => c[0])) + 1, h = Math.max(...p.cells.map(c => c[1])) + 1;
      const el = document.createElement('div');
      el.className = 'tray-piece' + (p.pos ? ' used' : '') + (state.selected === p.uid ? ' selected' : '');
      el.style.gridTemplateColumns = `repeat(${w}, var(--mini))`;
      el.dataset.uid = p.uid;
      const set = new Set(p.cells.map(c => c.join(',')));
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const c = document.createElement('div');
        c.className = 'mini';
        if (set.has(x + ',' + y)) { c.classList.add('on'); c.style.background = colorOf(p); c.dataset.cx = x; c.dataset.cy = y; }
        el.appendChild(c);
      }
      trayEl.appendChild(el);
    }
  }

  // ---------- 드래그 ----------
  let drag = null; // { p, anchor, startX, startY, moved, fromBoard, ghost, px, py }

  function buildGhost() {
    const { p } = drag;
    const w = Math.max(...p.cells.map(c => c[0])) + 1, h = Math.max(...p.cells.map(c => c[1])) + 1;
    const g = drag.ghost || document.createElement('div');
    g.className = 'ghost';
    g.innerHTML = '';
    g.style.gridTemplateColumns = `repeat(${w}, var(--cell))`;
    const set = new Set(p.cells.map(c => c.join(',')));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const c = document.createElement('div');
      c.className = 'cell';
      if (set.has(x + ',' + y)) { c.classList.add('on'); c.style.background = colorOf(p); }
      g.appendChild(c);
    }
    if (!drag.ghost) { dragLayer.appendChild(g); drag.ghost = g; }
    positionGhost();
  }

  function dropTarget() {
    const r = boardEl.getBoundingClientRect();
    const cs = state.cellSize;
    const bx = Math.floor((drag.px - r.left) / cs), by = Math.floor((drag.py - r.top) / cs);
    return { ox: bx - drag.anchor[0], oy: by - drag.anchor[1], inside: drag.px >= r.left && drag.px < r.right && drag.py >= r.top && drag.py < r.bottom };
  }

  function positionGhost() {
    const cs = state.cellSize;
    drag.ghost.style.left = (drag.px - (drag.anchor[0] + 0.5) * cs) + 'px';
    drag.ghost.style.top = (drag.py - (drag.anchor[1] + 0.5) * cs) + 'px';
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
    if (mini) {
      p = state.pieces[+mini.parentElement.dataset.uid];
      anchor = [+mini.dataset.cx, +mini.dataset.cy];
    } else if (cell) {
      const v = state.grid[+cell.dataset.y][+cell.dataset.x];
      p = state.pieces[v - 1];
      anchor = [+cell.dataset.x - p.pos.x, +cell.dataset.y - p.pos.y];
      fromBoard = true;
    } else if (e.target.closest('.tray-piece')) {
      p = state.pieces[+e.target.closest('.tray-piece').dataset.uid];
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
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 6) return;
      drag.moved = true;
      state.selected = drag.p.uid;
      if (drag.fromBoard) unplace(drag.p);
      renderAll();
      buildGhost();
    } else positionGhost();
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
    if (t.inside && canPlace(d.p.cells, t.ox, t.oy, d.p.uid)) place(d.p, t.ox, t.oy);
    cancelDrag();
    afterChange();
  }

  function cancelDrag() {
    if (drag && drag.ghost) drag.ghost.remove();
    drag = null;
  }

  function rotateDragging(fn) {
    if (drag && drag.moved) {
      const t = transform(drag.p.cells, drag.anchor, fn);
      drag.p.cells = t.cells; drag.anchor = t.anchor;
      buildGhost();
      return true;
    }
    return false;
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
    if (!state.playing) return;
    if (e.target.closest('#screen-game')) {
      e.preventDefault();
      if (!rotateDragging(rotFn)) transformSelected(rotFn);
    }
  });
  document.addEventListener('wheel', e => {
    if (drag && drag.moved) { e.preventDefault(); rotateDragging(e.deltaY > 0 ? rotFn : ([x, y]) => [y, -x]); }
  }, { passive: false });
  document.addEventListener('keydown', e => {
    if (!state.playing || e.target.tagName === 'INPUT') return;
    const k = e.key.toLowerCase();
    if (k === 'r' || k === 'ㄱ') { if (!rotateDragging(rotFn)) transformSelected(rotFn); }
    else if (k === 'f' || k === 'ㄹ') { if (!rotateDragging(flipFn)) transformSelected(flipFn); }
    else if (k === 'h' || k === 'ㅗ') useHint();
    else if (k === 'escape') { cancelDrag(); state.selected = null; renderAll(); }
  });

  const rotLeftFn = ([x, y]) => [y, -x];
  $('tool-right').onclick = () => transformSelected(rotFn);
  $('tool-left').onclick = () => transformSelected(rotLeftFn);
  $('tool-flip').onclick = () => transformSelected(flipFn);
  $('btn-reset').onclick = resetBoard;
  $('btn-hint').onclick = useHint;
  $('btn-quit').onclick = () => {
    if (!state.playing) return;
    stopTimer();
    modal('그만할까요?', '깬 라운드는 기록돼 있어요.', [
      ['계속하기', beginTimer, true],
      ['라운드 선택', showLevels],
    ]);
  };

  window.addEventListener('resize', () => { if (state.puzzle) { renderTray(); layout(); renderAll(); } });
  // 웹폰트가 늦게 로드되면 판 크기를 다시 잡는다
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (state.puzzle) { layout(); renderAll(); } });

  $('start-form').addEventListener('submit', e => {
    e.preventDefault();
    const name = $('nickname').value.trim();
    if (!name) return;
    try { localStorage.setItem('blukus.nickname', name); } catch {}
    enter(name);
  });
  try { $('nickname').value = localStorage.getItem('blukus.nickname') || ''; } catch {}
  $('btn-home').onclick = toTitle;
  $('btn-new').onclick = newGame;
  renderRanking();
  // 관리자 화면에서 기록·설정을 바꾸면 시작 화면을 다시 그린다
  window.Game = {
    refreshTitle: () => renderRanking(state.nickname),
    // 호스트로 바로 라운드 선택 화면에 들어간다
    enterAsHost: () => enter('호스트'),
  };
})();
