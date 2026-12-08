// 블록 정의: 1~5칸 폴리오미노 21종
(function (root) {
  const PIECES = [
    { id: 'p1',  cells: [[0,0]] },
    { id: 'p2',  cells: [[0,0],[1,0]] },
    { id: 'i3',  cells: [[0,0],[1,0],[2,0]] },
    { id: 'v3',  cells: [[0,0],[0,1],[1,1]] },
    { id: 'i4',  cells: [[0,0],[1,0],[2,0],[3,0]] },
    { id: 'l4',  cells: [[0,0],[0,1],[0,2],[1,2]] },
    { id: 't4',  cells: [[0,0],[1,0],[2,0],[1,1]] },
    { id: 's4',  cells: [[1,0],[2,0],[0,1],[1,1]] },
    { id: 'o4',  cells: [[0,0],[1,0],[0,1],[1,1]] },
    { id: 'i5',  cells: [[0,0],[1,0],[2,0],[3,0],[4,0]] },
    { id: 'l5',  cells: [[0,0],[0,1],[0,2],[0,3],[1,3]] },
    { id: 'y5',  cells: [[0,0],[1,0],[2,0],[3,0],[1,1]] },
    { id: 'n5',  cells: [[0,0],[1,0],[2,0],[2,1],[3,1]] },
    { id: 'p5',  cells: [[0,0],[1,0],[0,1],[1,1],[0,2]] },
    { id: 'u5',  cells: [[0,0],[2,0],[0,1],[1,1],[2,1]] },
    { id: 'v5',  cells: [[0,0],[0,1],[0,2],[1,2],[2,2]] },
    { id: 'w5',  cells: [[0,0],[0,1],[1,1],[1,2],[2,2]] },
    { id: 'z5',  cells: [[0,0],[1,0],[1,1],[1,2],[2,2]] },
    { id: 't5',  cells: [[0,0],[1,0],[2,0],[1,1],[1,2]] },
    { id: 'f5',  cells: [[1,0],[2,0],[0,1],[1,1],[1,2]] },
    { id: 'x5',  cells: [[1,0],[0,1],[1,1],[2,1],[1,2]] },
  ];

  function normalize(cells) {
    const minX = Math.min(...cells.map(c => c[0]));
    const minY = Math.min(...cells.map(c => c[1]));
    return cells
      .map(([x, y]) => [x - minX, y - minY])
      .sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  }
  // 시계 방향 90도 회전
  function rotate(cells) { return normalize(cells.map(([x, y]) => [-y, x])); }
  // 좌우 뒤집기
  function flip(cells) { return normalize(cells.map(([x, y]) => [-x, y])); }
  function key(cells) { return normalize(cells).map(c => c.join(',')).join(';'); }

  // 회전/뒤집기로 나올 수 있는 모든 고유 모양
  function orientations(cells) {
    const out = [];
    const seen = new Set();
    let cur = normalize(cells);
    for (let f = 0; f < 2; f++) {
      for (let r = 0; r < 4; r++) {
        const k = key(cur);
        if (!seen.has(k)) { seen.add(k); out.push(cur); }
        cur = rotate(cur);
      }
      cur = flip(cur);
    }
    return out;
  }

  const api = { PIECES, normalize, rotate, flip, key, orientations };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Pieces = api;
})(this);
