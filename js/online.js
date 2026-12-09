// 온라인 랭킹 (수파베이스). 서버 설정은 tools/supabase.sql 참고.
// 진행 기록(깬 라운드·찬스)은 각 기기에 저장하고, 서버에는 랭킹(닉네임·최고 라운드)만 보낸다.
// 서버는 한 번에 1라운드씩만 기록을 올려 준다. 그래서 라운드를 깰 때마다 보내고,
// 인터넷이 끊겨 못 보낸 라운드는 다음에 순서대로 이어서 보낸다.
const Online = (() => {
  const URL = 'https://mmkkbcdmeskwqnppwwiq.supabase.co/rest/v1';
  const KEY = 'sb_publishable_-S2JA3OLbPDFqUEW_0lzpw_rvQ-G5Sh'; // 공개용 키 (읽기 + 정해진 함수만 실행 가능)
  const PENDING = 'blukus.online.pending2'; // { 닉네임: { round: 서버에 보낼 가장 높은 라운드, pin } }
  const KNOWN = 'blukus.online.known';     // { 닉네임: 서버에 있다고 확인한 라운드 }
  const enabled = !!(URL && KEY);

  const load = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  async function api(path, body) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    try {
      const res = await fetch(URL + path, {
        method: body ? 'POST' : 'GET',
        headers: { apikey: KEY, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
        signal: ctrl.signal,
      });
      const text = await res.text();
      const data = text ? JSON.parse(text) : null;
      if (!res.ok) throw Object.assign(new Error((data && data.message) || res.status), { status: res.status });
      return data;
    } finally { clearTimeout(timer); }
  }
  const rpc = (fn, args) => api('/rpc/' + fn, args);

  // 랭킹 위에서부터 limit 명 (all: 아직 라운드를 못 깬 닉네임도 포함 — 호스트용)
  const ranking = (limit = 10, all = false) =>
    api(`/ranking?select=name,best,at${all ? '' : '&best=gt.0'}&order=best.desc,at.asc&limit=${limit}`);

  // 닉네임 확인: 'ok' | 'new' | 'absent' | 'wrong' | 'locked'
  const claim = (name, pin, create) => rpc('claim_name', { p_name: name, p_pin: pin, p_create: create });

  // 라운드 클리어를 서버로 (밀린 것까지 순서대로). 한 번에 하나씩만 돌린다.
  let chain = Promise.resolve();
  function submit(name, pin, round) {
    if (!enabled || !pin) return Promise.resolve();
    const pending = load(PENDING);
    const p = pending[name];
    if (!p || p.pin !== pin || round > p.round) { pending[name] = { round: Math.max(round, p && p.pin === pin ? p.round : 0), pin }; save(PENDING, pending); }
    return flush();
  }
  function flush() {
    chain = chain.then(async () => {
      const pending = load(PENDING), known = load(KNOWN);
      for (const name of Object.keys(pending)) {
        const { round: target, pin } = pending[name];
        let have = known[name] || 0;
        for (let guard = 0; have < target && guard < 60; guard++) {
          const got = await rpc('submit_round', { p_name: name, p_pin: pin, p_round: have + 1 });
          if (got === -1) { have = known[name] || 0; break; } // 비밀번호가 바뀜: 이 기록은 버린다
          // 서버가 돌려준 값이 지금 서버 기록: 더 높으면 거기까지 된 것이고,
          // 더 낮으면(호스트가 지웠거나 처음) 거기서부터 다시 하나씩 올린다
          if (typeof got !== 'number' || got === have) break;
          have = got;
        }
        known[name] = have; save(KNOWN, known);
        const now = load(PENDING);
        if (now[name] && now[name].round === target && now[name].pin === pin) { delete now[name]; save(PENDING, now); }
      }
    }).catch(() => {}); // 오프라인: 다음 기회에 다시
    return chain;
  }
  // 다시 연결되거나 페이지를 열면 밀린 기록 보내기
  if (enabled) {
    addEventListener('online', flush);
    setTimeout(flush, 1000);
  }

  // 호스트
  let hostPin = null;
  async function hostLogin(pin) {
    const ok = await rpc('host_check', { p_pin: pin });
    if (ok === true) hostPin = pin;
    return ok === true;
  }
  const forgetKnown = name => {
    const known = load(KNOWN);
    if (name === undefined) save(KNOWN, {}); else { delete known[name]; save(KNOWN, known); }
  };
  async function hostDelete(name) { await rpc('host_delete', { p_pin: hostPin, p_name: name }); forgetKnown(name); }
  async function hostClear() { await rpc('host_clear', { p_pin: hostPin }); forgetKnown(); }

  return {
    enabled, ranking, claim, submit, flush,
    hostLogin, hostDelete, hostClear,
    hasHostPin: () => hostPin !== null,
  };
})();
