// 배경에 내리는 눈
(() => {
  const cv = document.getElementById('snow');
  if (!cv || !cv.getContext) return;
  const ctx = cv.getContext('2d');
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let W = 0, H = 0, flakes = [];
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round(Math.min(90, W * H / 14000));
    flakes = Array.from({ length: n }, () => ({
      x: Math.random() * W, y: Math.random() * H,
      r: 1 + Math.random() * 2.6, s: .3 + Math.random() * .9, w: Math.random() * Math.PI * 2,
    }));
  }
  function frame() {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(255,255,255,.75)';
    ctx.beginPath(); // 눈송이를 한 경로에 모아 한 번에 칠한다
    for (const f of flakes) {
      f.y += f.s; f.w += .01; f.x += Math.sin(f.w) * .4;
      if (f.y > H + 5) { f.y = -5; f.x = Math.random() * W; }
      ctx.moveTo(f.x + f.r, f.y); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
    }
    ctx.fill();
    if (!reduce) requestAnimationFrame(frame); // 탭이 숨겨지면 브라우저가 알아서 멈춘다
  }
  let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(resize, 150); });
  resize(); frame();
})();
