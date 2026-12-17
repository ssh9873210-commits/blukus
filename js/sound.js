// 배경음악과 효과음. 음원 파일 없이 Web Audio로 직접 합성한다 (용량 0).
// 배경음악: 'Jingle Bells' 후렴 (1857년 곡, 저작권 만료)을 오르골 소리로.
const Sound = (() => {
  let ctx = null, master = null, musicBus = null, sfxBus = null;
  const MUSIC_VOL = 0.11;
  const BGM_KEY = 'blukus.bgm'; // 배경음악 켜기/끄기 (효과음은 늘 켜짐)
  let musicOn = true;
  try { localStorage.removeItem('blukus.sound'); musicOn = localStorage.getItem(BGM_KEY) !== 'off'; } catch {}

  // 브라우저는 사용자가 화면을 누른 뒤에만 소리를 낼 수 있다
  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 1; master.connect(ctx.destination);
    musicBus = ctx.createGain(); musicBus.gain.value = MUSIC_VOL; musicBus.connect(master);
    sfxBus = ctx.createGain(); sfxBus.gain.value = 0.32; sfxBus.connect(master);
    return true;
  }

  const hz = n => 440 * Math.pow(2, (n - 69) / 12); // MIDI 번호 → 주파수

  // 오르골/종 소리: 사인파 + 배음, 빠르게 울리고 천천히 사라진다
  function bell(bus, midi, t, dur, vol = 1) {
    const f = hz(midi);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(bus);
    for (const [mul, amp] of [[1, 1], [2, 0.35], [3.01, 0.12]]) {
      const o = ctx.createOscillator(), a = ctx.createGain();
      o.type = 'sine'; o.frequency.value = f * mul; a.gain.value = amp;
      o.connect(a); a.connect(g);
      o.start(t); o.stop(t + dur + 0.05);
    }
  }
  function tone(bus, type, f0, f1, t, dur, vol) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus);
    o.start(t); o.stop(t + dur + 0.02);
  }

  // ---------- 배경음악 ----------
  // [음, 박자] (C5 = 72). 박자 단위: 4분음표 = 1
  const E = 76, F = 77, G = 79, D = 74, C = 72;
  const A1 = [[E,1],[E,1],[E,2], [E,1],[E,1],[E,2], [E,1],[G,1],[C,1.5],[D,.5], [E,4]];
  const MELODY = [
    ...A1,
    [F,1],[F,1],[F,1.5],[F,.5], [F,1],[E,1],[E,1],[E,.5],[E,.5], [E,1],[D,1],[D,1],[E,1], [D,2],[G,2],
    ...A1,
    [F,1],[F,1],[F,1],[F,1], [F,1],[E,1],[E,1],[E,.5],[E,.5], [G,1],[G,1],[F,1],[D,1], [C,4],
  ];
  // 마디마다 베이스 (근음, 5음) — 16마디
  const BASS = ['C','C','C','C','F','C','D','G','C','C','C','C','F','C','G','C'];
  const ROOT = { C: 48, F: 53, D: 50, G: 43 };
  const BPM = 112, BEAT = 60 / BPM;
  const LOOP_BEATS = 64;

  let playing = false, timer = null, loopStart = 0;
  const events = []; // [박자 위치, 종류, 음]
  {
    let b = 0;
    for (const [n, d] of MELODY) { events.push([b, 'm', n, d]); b += d; }
    BASS.forEach((ch, i) => {
      events.push([i * 4, 'b', ROOT[ch], 2]);
      events.push([i * 4 + 2, 'b', ROOT[ch] + 7, 2]);
    });
    events.sort((a, b) => a[0] - b[0]);
  }
  let next = 0, loopIdx = 0;
  function schedule() {
    const ahead = ctx.currentTime + 0.25;
    while (true) {
      const ev = events[next];
      const t = loopStart + (loopIdx * LOOP_BEATS + ev[0]) * BEAT;
      if (t > ahead) break;
      if (t >= ctx.currentTime - 0.05) {
        if (ev[1] === 'm') bell(musicBus, ev[2], t, Math.max(0.5, ev[3] * BEAT * 1.6), 0.9);
        else bell(musicBus, ev[2], t, ev[3] * BEAT, 0.45);
      }
      if (++next >= events.length) { next = 0; loopIdx++; }
    }
  }
  function startMusic() {
    if (playing || !musicOn || !init()) return;
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.gain.setValueAtTime(MUSIC_VOL, ctx.currentTime);
    playing = true;
    next = 0; loopIdx = 0;
    loopStart = ctx.currentTime + 0.1;
    schedule();
    timer = setInterval(schedule, 100);
  }

  // ---------- 효과음 ----------
  const SFX = {
    // 블록 놓기: 짧은 '톡'
    place: t => { tone(sfxBus, 'sine', 520, 820, t, 0.09, 0.5); tone(sfxBus, 'triangle', 1300, 1000, t, 0.05, 0.12); },
    // 돌리기/뒤집기: 아주 작은 '틱'
    turn: t => tone(sfxBus, 'triangle', 1500, 1200, t, 0.04, 0.12),
    // 그림 완성: 올라가는 종소리
    clear: t => [72, 76, 79, 84, 88].forEach((n, i) => bell(sfxBus, n, t + i * 0.09, 0.9, 0.55)),
    // 찬스: 반짝이는 소리
    chance: t => [84, 88, 91, 96].forEach((n, i) => bell(sfxBus, n, t + i * 0.05, 0.5, 0.35)),
    // 찬스 보너스 받음
    bonus: t => [79, 84, 88, 91, 96].forEach((n, i) => bell(sfxBus, n, t + i * 0.07, 0.7, 0.4)),
    // 실패
    fail: t => [67, 63, 60].forEach((n, i) => bell(sfxBus, n, t + i * 0.18, 0.7, 0.5)),
    // 전체 완성
    win: t => [72, 76, 79, 84, 79, 84, 88, 91, 96].forEach((n, i) => bell(sfxBus, n, t + i * 0.11, 1.2, 0.5)),
  };
  function play(name) {
    if (!ctx || !SFX[name]) return;
    SFX[name](ctx.currentTime + 0.01);
  }

  // 화면을 처음 누를 때 음악 시작
  function unlock() { init(); startMusic(); }
  addEventListener('pointerdown', unlock, { once: true });
  addEventListener('keydown', unlock, { once: true });
  // 다른 탭으로 가면 소리 멈춤
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    document.hidden ? ctx.suspend() : ctx.resume();
  });

  function stopMusic() {
    if (!playing) return;
    playing = false;
    clearInterval(timer);
    // 이미 예약된 음은 소리만 빠르게 줄인다
    musicBus.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
  }

  const listeners = [];
  function setMusic(on) {
    musicOn = on;
    try { localStorage.setItem(BGM_KEY, on ? 'on' : 'off'); } catch {}
    on ? startMusic() : stopMusic();
    listeners.forEach(fn => fn(on));
  }

  return {
    play,
    musicOn: () => musicOn,
    toggleMusic: () => setMusic(!musicOn),
    onMusicChange: fn => { listeners.push(fn); fn(musicOn); },
  };
})();
