// 퍼즐 생성기: 그림(ASCII)을 블록들로 채우는 해를 찾아 js/puzzles.js 로 저장한다.
// 사용법: node tools/generate-puzzles.js [seed]
const fs = require('fs');
const path = require('path');
const { PIECES, orientations } = require('../js/pieces.js');

// '#' = 채워야 할 칸. 대략 쉬운 것 → 어려운 것 순서.
const PICTURES = [
  { name: '상자', art: ['###', '###', '###'] },
  { name: '계단', art: ['#...', '##..', '###.', '####'] },
  { name: '화살표', art: ['...#..', '...##.', '######', '...##.', '...#..'] },
  { name: '망치', art: ['#####', '#####', '..#..', '..#..', '..#..'] },
  { name: '다이아몬드', art: ['..#..', '.###.', '#####', '.###.', '..#..'] },
  { name: '작은 하트', art: ['.#.#.', '#####', '#####', '.###.', '..#..'] },
  { name: '트로피', art: ['#####', '#####', '.###.', '..#..', '.###.'] },
  { name: '로켓', art: ['..#..', '.###.', '.###.', '.###.', '.###.', '#####', '#.#.#'] },
  { name: '고양이', art: ['#...#', '##.##', '#####', '#.#.#', '#####', '.###.'] },
  { name: '집', art: ['..#..', '.###.', '#####', '#####', '##.##', '##.##'] },
  { name: '열쇠', art: ['.###.......', '##.##......', '#...#######', '##.##..#.#.', '.###.......'] },
  { name: '나무', art: ['...#...', '..###..', '.#####.', '..###..', '.#####.', '#######', '...#...', '...#...'] },
  { name: '우산', art: ['...###...', '.#######.', '#########', '....#....', '....#....', '..#.#....', '..###....'] },
  { name: '하트', art: ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'] },
  { name: '돛단배', art: ['....#....', '....##...', '....###..', '....#....', '#########', '.#######.', '..#####..'] },
  { name: '왕관', art: ['#..#..#', '#.###.#', '#######', '#######', '#######'] },
  { name: '자동차', art: ['..####..', '.######.', '########', '########', '.##..##.'] },
  { name: '물고기', art: ['.###...#', '#####.##', '########', '#####.##', '.###...#'] },
  { name: '모래시계', art: ['#######', '.#####.', '..###..', '...#...', '..###..', '.#####.', '#######'] },
  { name: '거북이', art: ['...###...', '..#####..', '#.#####.#', '#########', '..#####..', '.##...##.'] },
  { name: '성', art: ['#.#...#.#', '#########', '.#######.', '.###.###.', '.##...##.', '.##...##.'] },
  { name: '버섯', art: ['..####..', '.######.', '########', '########', '...##...', '...##...', '..####..'] },
  { name: '별', art: ['....#....', '...###...', '#########', '.#######.', '..#####..', '.###.###.', '##.....##'] },
  { name: '로봇', art: ['.#####.', '.#.#.#.', '.#####.', '...#...', '#######', '#.###.#', '#.###.#', '..#.#..', '..#.#..'] },
  { name: '꽃', art: ['.###.###.', '.#######.', '..#####..', '.#######.', '.###.###.', '....#....', '.##.#.##.', '..#####..', '....#....'] },
  { name: '기타', art: ['.........##', '........##.', '.......##..', '..##..##...', '.######....', '########...', '#######....', '######.....', '.####......'] },
  { name: '보석', art: ['..#####..', '.#######.', '#########', '#########', '.#######.', '..#####..', '...###...', '....#....'] },
  { name: '고래', art: ['........##.#', '.........###', '.######...#.', '########.##.', '###########.', '.##########.', '...######...'] },
  { name: '나비', art: ['##.....##', '###...###', '####.####', '#########', '.#######.', '####.####', '###...###'] },
  { name: '큰 하트', art: ['.###...###.', '#####.#####', '###########', '###########', '.#########.', '..#######..', '...#####...', '....###....', '.....#.....'] },
  // ---- 31~50: 크리스마스 그림 ----
  { name: '지팡이 사탕', art: ['.#####..', '#######.', '###.###.', '##...##.', '.....##.', '.....##.', '.....##.', '.....##.', '.....##.', '.....##.'] },
  { name: '양말', art: ['..####', '..####', '..####', '..####', '.#####', '######', '#####.', '.###..'] },
  { name: '촛불', art: ['...#...', '..###..', '...#...', '.#####.', '.#####.', '.#####.', '.#####.', '.#####.', '#######'] },
  { name: '눈송이', art: ['....#....', '.#..#..#.', '.##.#.##.', '..#####..', '#########', '..#####..', '.##.#.##.', '.#..#..#.', '....#....'] },
  { name: '루돌프', art: ['#.#...#.#', '###...###', '.#.....#.', '.#######.', '..#####..', '.##.#.##.', '..#####..', '...###...', '...###...'] },
  { name: '썰매', art: ['##.......', '##......#', '#########', '#########', '.#######.', '..#...#..', '#########'] },
  { name: '성탄 기차', art: ['.##.......', '.##..####.', '#########.', '##########', '##########', '.##.##.##.'] },
  { name: '산타 모자', art: ['.......##', '......###', '....####.', '...#####.', '..######.', '.#######.', '#########', '#########'] },
  { name: '종', art: ['....#....', '...###...', '..#####..', '..#####..', '.#######.', '.#######.', '#########', '#########', '....#....'] },
  { name: '리스', art: ['..#####..', '.#######.', '###...###', '##.....##', '##.....##', '###...###', '.#######.', '..#####..', '...###...'] },
  { name: '진저브레드맨', art: ['...###...', '...###...', '....#....', '#########', '#########', '..#####..', '..#####..', '..##.##..', '.###.###.', '.##...##.'] },
  { name: '크리스마스 트리', art: ['....#....', '...###...', '..#####..', '...###...', '..#####..', '.#######.', '..#####..', '.#######.', '#########', '...###...', '...###...'] },
  { name: '장갑', art: ['.###....', '#####...', '#####.##', '########', '#######.', '######..', '.#####..', '.#####..', '.#####..'] },
  { name: '눈사람', art: ['..###..', '..###..', '#######', '.#####.', '.#.#.#.', '.#####.', '..###..', '.#####.', '#######', '#######', '.#####.'] },
  { name: '큰 별', art: ['.....#.....', '....###....', '....###....', '###########', '.#########.', '..#######..', '..#######..', '.####.####.', '.###...###.', '##.......##'] },
  { name: '선물 상자', art: ['..##.##..', '...###...', '#########', '#########', '#########', '#########', '#########', '#########'] },
  { name: '리본 선물', art: ['.##...##.', '..##.##..', '#########', '#########', '####.####', '.#######.', '.#######.', '.#######.', '.#######.'] },
  { name: '큰 트리', art: ['.....#.....', '....###....', '...#####...', '....###....', '...#####...', '..#######..', '...#####...', '..#######..', '.#########.', '###########', '....###....', '....###....'] },
  { name: '오두막', art: ['....###....', '...#####...', '..#######..', '.#########.', '###########', '.#########.', '.##.###.##.', '.##.###.##.', '.#########.'] },
  { name: '스노우볼', art: ['..#####..', '.#######.', '#########', '#########', '#########', '#########', '.#######.', '..#####..', '.#######.', '#########'] },
];

// 시드 고정 난수
let seed = Number(process.argv[2] || 20261208);
function rand() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
function shuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

const ORIENTS = Object.fromEntries(PIECES.map(p => [p.id, orientations(p.cells)]));
const SIZE = Object.fromEntries(PIECES.map(p => [p.id, p.cells.length]));

// banned: 쓰지 않을 블록, prefer: 먼저 시도할 블록 (기존 해와 최대한 겹치는 다른 해를 찾기 위함)
function solve(art, nodeLimit, banned = new Set(), prefer = null) {
  const H = art.length, W = Math.max(...art.map(r => r.length));
  const grid = []; // null=비대상, 0=빈칸, id=채워짐
  for (let y = 0; y < H; y++) { grid.push([]); for (let x = 0; x < W; x++) grid[y].push(art[y][x] === '#' ? 0 : null); }
  const used = new Set();
  const placements = [];
  let nodes = 0;
  // 큰 블록을 우선 시도하되 약간 섞어서 다양한 해가 나오게 한다
  let order = shuffle(PIECES.map(p => p.id).filter(id => !banned.has(id))).sort((a, b) => SIZE[b] - SIZE[a] + (rand() - 0.5) * 1.5);
  if (prefer) order = [...order.filter(id => prefer.has(id)), ...order.filter(id => !prefer.has(id))];

  function regionsOk() {
    const minLeft = Math.min(...order.filter(id => !used.has(id)).map(id => SIZE[id]), 99);
    const seen = grid.map(r => r.map(() => false));
    let ones = 0, twos = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (grid[y][x] !== 0 || seen[y][x]) continue;
      let n = 0; const st = [[x, y]]; seen[y][x] = true;
      while (st.length) {
        const [cx, cy] = st.pop(); n++;
        for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
          const nx = cx + dx, ny = cy + dy;
          if (ny >= 0 && ny < H && nx >= 0 && nx < W && grid[ny][nx] === 0 && !seen[ny][nx]) { seen[ny][nx] = true; st.push([nx, ny]); }
        }
      }
      if (n === 1) { if (used.has('p1') || ++ones > 1) return false; }
      if (n === 2) { if (used.has('p2') || ++twos > 1) return false; }
      if (n < minLeft && n > 2) return false;
    }
    return true;
  }

  function rec() {
    if (++nodes > nodeLimit) return false;
    let fx = -1, fy = -1;
    outer: for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (grid[y][x] === 0) { fx = x; fy = y; break outer; }
    if (fx < 0) return true;
    for (const id of order) {
      if (used.has(id)) continue;
      for (const o of ORIENTS[id]) {
        // 정렬된 모양의 첫 칸이 (fx,fy)에 오도록 배치
        const ox = fx - o[0][0], oy = fy - o[0][1];
        let ok = true;
        for (const [cx, cy] of o) {
          const x = ox + cx, y = oy + cy;
          if (y < 0 || y >= H || x < 0 || x >= W || grid[y][x] !== 0) { ok = false; break; }
        }
        if (!ok) continue;
        for (const [cx, cy] of o) grid[oy + cy][ox + cx] = id;
        used.add(id); placements.push({ id, cells: o.map(([cx, cy]) => [ox + cx, oy + cy]) });
        if (regionsOk() && rec()) return true;
        placements.pop(); used.delete(id);
        for (const [cx, cy] of o) grid[oy + cy][ox + cx] = 0;
      }
    }
    return false;
  }
  return rec() ? placements : null;
}

const out = [];
PICTURES.forEach((pic, i) => {
  const round = i + 1;
  let sol = null;
  for (let t = 0; t < 400 && !sol; t++) sol = solve(pic.art, 200000);
  if (!sol) { console.error(`해 없음: ${round} ${pic.name}`); process.exit(1); }
  const area = sol.reduce((s, p) => s + p.cells.length, 0);
  // 제한시간: 그림 면적 기반, 후반일수록 빡빡하게
  const factor = 1 - (round - 1) * 0.008;
  // 여분 블록도 실제로 쓰이는 블록만 준다: 첫 해와 다른 블록 조합의 해를 더 찾아 블록을 합친다.
  // 그래서 주어진 블록은 모두 어떤 해에선가 쓰이고, 여러 방법으로 풀 수 있다.
  const target = round <= 10 ? 2 : round <= 20 ? 3 : 4;
  const base = new Set(sol.map(s => s.id));
  const solutions = [sol];
  const union = new Set(base);
  const seenSets = new Set([[...base].sort().join()]);
  const cands = [];
  for (let t = 0; t < 300 && cands.length < 40; t++) {
    const ids = [...union];
    const banned = new Set(shuffle(ids).slice(0, 1 + Math.floor(rand() * 2)));
    const alt = solve(pic.art, 30000, banned, union);
    if (!alt) continue;
    const k = alt.map(s => s.id).sort().join();
    if (seenSets.has(k)) continue;
    seenSets.add(k); cands.push(alt);
  }
  // 새 블록을 조금씩 더하는 해부터 골라 목표 여분 개수에 맞춘다
  while (union.size - base.size < target) {
    const left = target - (union.size - base.size);
    const scored = cands
      .map(c => ({ c, add: c.filter(p => !union.has(p.id)).length }))
      .filter(x => x.add > 0 && x.add <= left + 1)
      .sort((a, b) => Math.abs(a.add - left) - Math.abs(b.add - left) || a.add - b.add);
    if (!scored.length) break;
    const pick = scored[0].c;
    pick.forEach(p => union.add(p.id));
    solutions.push(pick);
  }
  // 힌트용: 주어진 블록만으로 되는 다른 해도 함께 저장 (최대 8개)
  for (const c of cands) {
    if (solutions.length >= 8) break;
    if (!solutions.includes(c) && c.every(p => union.has(p.id))) solutions.push(c);
  }
  // 검증: 주어진 블록은 모두 어떤 해에선가 쓰인다
  for (const id of union) if (!solutions.some(sl => sl.some(p => p.id === id))) { console.error('안 쓰이는 블록', round, id); process.exit(1); }
  const extra = union.size - base.size;
  const time = Math.round((30 + area * 2.5 + extra * 5) * factor / 5) * 5;
  // solutions 는 힌트에 쓰고, 완성 판정은 '그림이 다 찼는가'로만 한다.
  out.push({ round, name: pic.name, art: pic.art, pieces: shuffle([...union]), solutions: solutions.map(encodeSolution), area, time });
  console.log(`${String(round).padStart(2)} ${pic.name.padEnd(6)} 칸 ${String(area).padStart(2)} 필요 ${sol.length} 여분 ${extra} 해 ${solutions.length}개 시간 ${time}s`);
});

// 해를 짧은 문자열로: "u5=0020011121,p1=10" (칸마다 x,y 를 36진수 한 글자씩)
function encodeSolution(sol) {
  return sol.map(p => p.id + '=' + p.cells.map(([x, y]) => x.toString(36) + y.toString(36)).join('')).join(',');
}

const file = path.join(__dirname, '..', 'js', 'puzzles.js');
fs.writeFileSync(file, '// tools/generate-puzzles.js 로 자동 생성됨. 직접 수정하지 마세요.\nwindow.PUZZLES = ' + JSON.stringify(out).replace(/\},\{"round"/g, '},\n{"round"') + ';\n');
console.log('저장:', file);
