// 진행 기록 + 랭킹 (현재는 이 기기의 브라우저 localStorage).
// 닉네임별로 '클리어한 가장 높은 라운드'를 저장한다. 랭킹은 이 기록에서 만든다.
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

  // 닉네임이 클리어한 가장 높은 라운드 (없으면 0)
  function best(name) {
    const r = read()[name];
    return r ? r.best : 0;
  }
  // 라운드 클리어 기록. 더 높은 라운드일 때만 갱신
  function clear(name, round) {
    const data = read();
    if (!data[name] || !data[name].best || data[name].best < round) {
      data[name] = { ...(data[name] || {}), best: round, at: Date.now() };
      write(data);
    }
  }
  // 남은 산타 찬스 (닉네임별로 기기에 저장, 기록이 없으면 null)
  function chances(name) {
    const r = read()[name];
    return r && typeof r.chances === 'number' ? r.chances : null;
  }
  function setChances(name, n) {
    const data = read();
    data[name] = { best: 0, at: Date.now(), ...(data[name] || {}), chances: n };
    write(data);
  }
  // 랭킹: 높은 라운드 순, 같으면 먼저 달성한 사람 먼저
  function ranking(limit = 10) {
    return Object.entries(read())
      .map(([name, r]) => ({ name, best: r.best, at: r.at }))
      .filter(r => r.best > 0)
      .sort((a, b) => b.best - a.best || a.at - b.at)
      .slice(0, limit);
  }
  // 호스트용: 전체 기록, 닉네임 기록 삭제, 전체 삭제
  function all() {
    return Object.entries(read())
      .map(([name, r]) => ({ name, best: r.best, at: r.at }))
      .filter(r => r.best > 0)
      .sort((a, b) => b.best - a.best || a.at - b.at);
  }
  function remove(name) {
    const data = read();
    delete data[name];
    write(data);
  }
  function removeAll() {
    write({});
    try { localStorage.removeItem(OLD_RANKING); } catch {}
  }
  return { best, clear, chances, setChances, ranking, all, remove, removeAll };
})();

// 호스트 모드: 켜져 있으면 모든 라운드가 열리고 플레이 기록은 남지 않는다.
// 이 탭을 닫으면 꺼진다 (sessionStorage).
const Host = (() => {
  const KEY = 'blukus.host';
  let on = false;
  try { on = sessionStorage.getItem(KEY) === '1'; } catch {}
  function set(v) {
    on = !!v;
    try { v ? sessionStorage.setItem(KEY, '1') : sessionStorage.removeItem(KEY); } catch {}
  }
  return { isOn: () => on, set };
})();
