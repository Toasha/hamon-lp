// アプリの画面の動画(data-clip)。見えている間だけ流し、見えなくなったら止める
// 同じ figure の中の2本(2台の端末)は、2本とも終わってから一緒に頭に戻し、ずれないようにする
// 動きを減らす設定では流さず、止め絵だけを出す
(() => {
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const groups = [...document.querySelectorAll("figure.phones")].map(fig => [...fig.querySelectorAll("video[data-clip]")]);
  // 暗い表示用の動画がある物(地の色まで描いた動画)は、表示に合わせて選ぶ
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  if (dark) document.querySelectorAll("video[data-clip-dark]").forEach(v => { v.poster = v.dataset.clipDark + ".jpg"; });
  if (reduceMotion || !groups.length) return;
  const clipOf = v => (dark && v.dataset.clipDark) || v.dataset.clip;
  const load = v => { if (!v.src) { v.src = clipOf(v) + ".mp4"; v.preload = "auto"; } };
  const playAll = vs => vs.forEach(v => { load(v); v.play().catch(() => {}); });
  // 組の全部が終わってから、全部を頭に戻して一緒に流す
  // (1本目の終わりで戻すと、同じ長さの2本目の終わりの知らせが戻した直後に届き、2本目だけ止まってしまうため)
  for (const vs of groups) {
    const restart = () => {
      if (!vs.every(v => v.ended)) return;
      vs.forEach(v => { v.currentTime = 0; });
      playAll(vs);
    };
    vs.forEach(v => v.addEventListener("ended", restart));
  }
  if (!("IntersectionObserver" in window)) { groups.forEach(playAll); return; }
  const byFigure = new Map(groups.map(vs => [vs[0].closest("figure"), vs]));
  const io = new IntersectionObserver(entries => {
    for (const e of entries) {
      const vs = byFigure.get(e.target);
      if (e.isIntersecting) playAll(vs); else vs.forEach(v => v.pause());
    }
  }, { rootMargin: "200px 0px", threshold: 0.25 });
  byFigure.forEach((_, fig) => io.observe(fig));
})();
