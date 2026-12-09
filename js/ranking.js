// 진행 기록 + 랭킹 (이 기기의 브라우저 localStorage).
// 닉네임별 기록: { best: 지금 게임에서 깬 라운드, top: 랭킹용 역대 최고 라운드, at: top 달성 시각,
//                 chances: 남은 찬스, bonus: 받은 보너스 라운드들 }
// 서버 랭킹(구글 시트 등)으로 바꿀 땐 이 파일만 교체하면 된다.
const Progress = (() => {
  const KEY = 'blukus.progress.v1';
  const OLD_RANKING = 'blukus.ranking.v1';

  function read() {
    try {
      const data = JSON.parse(localStorage.getItem(KEY));
      if (data && typeof data === 'object') return data;
    } catch {}
    // 예전 랭킹 기록이 있으면 옮겨온다 (도달 라운드 → 클리어 라운드)
    const data = {};
    try {
      for (const r of JSON.parse(localStorage.getItem(OLD_RANKING)) || []) {
        const best = r.cleared ? 30 : Math.max(0, (r.round || 1) - 1);
        if (!data[r.name] || data[r.name].best < best) data[r.name] = { best, at: r.date || Date.now() };
      }
    } catch {}
    return data;
  }
  function write(data) {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {}
  }
  const rec = name => read()[name] || null;
  function patch(name, obj) {
    const data = read();
    data[name] = { best: 0, at: Date.now(), ...(data[name] || {}), ...obj };
    write(data);
  }
  const list = () => Object.entries(read())
    .map(([name, r]) => ({ name, best: Math.max(r.top || 0, r.best || 0), at: r.at }))
    .filter(r => r.best > 0)
    .sort((a, b) => b.best - a.best || a.at - b.at);

  return {
    // 클리어한 최고 라운드 (없으면 0)
    best: name => (rec(name) || {}).best || 0,
    // 라운드 클리어 기록: 더 높은 라운드일 때만 갱신 (랭킹 최고 기록도 함께)
    clear(name, round) {
      const r = rec(name) || {};
      if ((r.best || 0) >= round) return;
      const top = Math.max(r.top || 0, r.best || 0);
      patch(name, round > top ? { best: round, top: round, at: Date.now() } : { best: round, top });
    },
    // 남은 찬스 (기록이 없으면 null)
    chances(name) {
      const r = rec(name);
      return r && typeof r.chances === 'number' ? r.chances : null;
    },
    setChances: (name, n) => patch(name, { chances: n }),
    // 이번 게임에서 이미 받은 보너스 라운드들 (새 게임 때 비운다)
    bonus: name => (rec(name) || {}).bonus || [],
    setBonus: (name, arr) => patch(name, { bonus: arr }),
    // 새 게임: 깬 라운드·찬스·보너스만 처음 상태로. 랭킹 최고 기록(top)은 그대로 남는다
    reset(name, chances) {
      const r = rec(name) || {};
      patch(name, { top: Math.max(r.top || 0, r.best || 0), best: 0, chances, bonus: [] });
    },
    // 랭킹: 높은 라운드 순, 같으면 먼저 달성한 사람 먼저
    ranking: (limit = 10) => list().slice(0, limit),
    // 호스트용
    all: list,
    remove(name) { const data = read(); delete data[name]; write(data); },
    removeAll() { write({}); try { localStorage.removeItem(OLD_RANKING); } catch {} },
  };
})();

// 호스트 모드: 켜져 있으면 모든 라운드가 열리고 플레이 기록은 남지 않는다.
// 이 탭을 닫으면 꺼진다 (sessionStorage).
const Host = (() => {
  const KEY = 'blukus.host';
  let on = false;
  try { on = sessionStorage.getItem(KEY) === '1'; } catch {}
  return {
    isOn: () => on,
    set(v) {
      on = !!v;
      try { v ? sessionStorage.setItem(KEY, '1') : sessionStorage.removeItem(KEY); } catch {}
    },
  };
})();
