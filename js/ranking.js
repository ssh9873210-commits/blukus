// 랭킹 저장소 (현재는 브라우저 localStorage). 서버 랭킹으로 바꿀 땐 이 파일만 교체하면 된다.
const Ranking = (() => {
  const KEY = 'blukus.ranking.v1';
  const MAX = 10;
  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
  }
  function add(name, round, cleared) {
    const list = load();
    const entry = { name, round, cleared: !!cleared, date: Date.now() };
    list.push(entry);
    list.sort((a, b) => b.round - a.round || (b.cleared - a.cleared) || a.date - b.date);
    const top = list.slice(0, MAX);
    try { localStorage.setItem(KEY, JSON.stringify(top)); } catch {}
    return entry;
  }
  return { load, add };
})();
