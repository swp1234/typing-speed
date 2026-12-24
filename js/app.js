// Typing test. The first key starts the clock, and every finished sentence adds a wagon to the train.
(() => {
  "use strict";
  const STORAGE_KEY = "typing_v2", $ = id => document.getElementById(id), root = document.documentElement;
  const i18n = window.i18n, t = (key, values = {}) => Object.entries(values).reduce((text, [name, value]) => text.replace(`{${name}}`, value), i18n.t(key));
  const ENTRIES = ["es_typing_speed_primary", "es_typing_speed_easy", "es_typing_speed_normal", "es_typing_speed_hard"];
  const asked = new URLSearchParams(location.search).get("source"), entry = ENTRIES.includes(asked) ? asked : "direct";

  const sentEvents = new Set();
  function trackTyping(name) {
    if (sentEvents.has(name) || typeof gtag !== "function") return;
    sentEvents.add(name);
    gtag("event", name, { app_slug: "typing-speed", entry_surface: entry });
  }

  const load = () => { try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch (_) { return {}; } };
  const saved = { text: "own", seconds: 30, best: {}, ...load() };
  if (![30, 60].includes(saved.seconds)) saved.seconds = 30;
  const save = () => { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(saved)); } catch (_) { /* storage is off */ } };

  // Units: keystrokes a minute for Korean, characters for Chinese, Japanese and Russian, words of five characters for the rest.
  const textLang = () => saved.text === "en" ? "en" : i18n.currentLang;
  const perWord = () => ["ko", "zh", "ja", "ru"].includes(textLang()) ? 1 : 5;
  const unit = () => textLang() === "en" && ["ko", "zh", "ja", "ru"].includes(i18n.currentLang) ? "WPM" : t("play.unit");
  const bestKey = () => `${textLang()}-${saved.seconds}`;
  const VOWEL_KEYS = [1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 1, 1, 2, 2, 2, 1, 1, 2, 1];
  const FINAL_KEYS = [0, 1, 1, 2, 1, 2, 2, 1, 1, 2, 2, 2, 2, 2, 2, 2, 1, 1, 2, 1, 1, 1, 1, 1, 1, 1, 1, 1];
  function strokes(char) {
    const code = char.charCodeAt(0) - 0xAC00;
    return code < 0 || code > 11171 ? 1 : 1 + VOWEL_KEYS[Math.floor(code % 588 / 28)] + FINAL_KEYS[code % 28];
  }
  // Curly quotes, full-width marks and similar twins count as the same key.
  const TWINS = { "’": "'", "‘": "'", "，": ",", "、": ",", "。": ".", "．": ".", "ё": "е", "।": ".", "　": " ", "\u00a0": " " };
  const plain = text => text.normalize("NFC").replace(/[’‘，、。．ё।　\u00a0]/g, char => TWINS[char]).replace(/^ +/, "").replace(/ {2,}/g, " ");

  // Lines the typed text up with the start of the sentence (edit distance), so one missing letter or space does not turn the rest red.
  function compare(target, typed) {
    const want = [...target], have = [...typed], cost = [want.map((_, j) => j).concat(want.length)];
    have.forEach((char, i) => {
      const row = [i + 1];
      want.forEach((key, j) => { row.push(Math.min(cost[i][j] + (key === char ? 0 : 1), cost[i][j + 1] + 1, row[j] + 1)); });
      cost.push(row);
    });
    const last = cost[have.length];
    let end = 0;
    last.forEach((value, j) => { if (value < last[end] || value === last[end] && Math.abs(j - have.length) < Math.abs(end - have.length)) end = j; });
    const marks = want.map(() => "");
    let i = have.length, j = end, good = 0;
    while (i || j) {
      const same = i && j && want[j - 1] === have[i - 1];
      if (i && j && cost[i][j] === cost[i - 1][j - 1] + (same ? 0 : 1)) {
        marks[j - 1] = same ? "ok" : "bad";
        if (same) good += strokes(want[j - 1]);
        i--; j--;
      } else if (j && cost[i][j] === cost[i][j - 1] + 1) marks[--j] = "bad";
      else i--;
    }
    return { marks, good, bad: last[end] };
  }

  let run, timer = 0;
  const box = $("typeBox");
  function newRun() {
    clearInterval(timer);
    const pool = [...window.TYPING_TEXTS[textLang()]];
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    run = { phase: "ready", pool, line: 0, begun: 0, good: 0, misses: 0, bad: 0, missed: {}, trail: [], cars: 0, record: false };
    box.value = "";
    composing = "";
    render();
  }
  const sentence = (ahead = 0) => run.pool[(run.line + ahead) % run.pool.length];
  // Half-finished syllables and unconverted readings are not judged yet.
  let composing = "";
  function settled() {
    const value = box.value;
    if (["ko", "zh", "ja", "hi"].includes(textLang()) && composing && value.endsWith(composing)) return value.slice(0, -composing.length);
    // Safari types Korean without composition events, and the last syllable can still change until the next key.
    return textLang() === "ko" ? value.replace(/[ㄱ-ㅣ가-힣]$/, "") : value;
  }
  function judge(value) {
    const target = plain(sentence()), result = compare(target, plain(value));
    if (result.bad > run.bad) {
      run.misses += result.bad - run.bad;
      result.marks.forEach((mark, index) => {
        if (mark !== "bad" || run.marks?.[index] === "bad") return;
        const char = [...target][index];
        if (/\p{L}/u.test(char)) run.missed[char] = (run.missed[char] || 0) + 1;
      });
    }
    run.bad = result.bad;
    run.marks = result.marks;
    run.now = result.good;
  }
  function lineDone(value) {
    const target = plain(sentence()), typed = plain(value).trimEnd();
    return typed.length > target.length + 1 || typed.length >= target.length * 0.85 && typed.at(-1) === target.at(-1);
  }
  function nextLine() {
    judge(box.value.at(-1) === plain(sentence()).at(-1) ? box.value : settled());
    run.good += run.now;
    run.now = run.bad = 0;
    run.marks = [];
    run.line++;
    run.cars++;
    composing = "";
    box.value = "";
  }
  function typed() {
    if (run.phase === "over") { box.value = ""; return; }
    if (run.phase === "ready") {
      if (!box.value.trim()) return;
      run.phase = "running";
      run.begun = performance.now();
      timer = setInterval(tick, 100);
      trackTyping("typing_test_start");
    }
    const waits = composing && textLang() !== "en" && ["ko", "zh", "ja", "hi"].includes(i18n.currentLang);
    if (!waits && lineDone(box.value)) nextLine(); else judge(settled());
    render();
  }
  const total = () => run.good + (run.now || 0);
  const passed = () => run.begun ? Math.min(saved.seconds, (performance.now() - run.begun) / 1000) : 0;
  const speedNow = seconds => seconds < 2 ? 0 : Math.round(total() / perWord() * 60 / seconds);
  const accuracyNow = () => total() + run.misses ? Math.floor(100 * total() / (total() + run.misses)) : 100;
  function tick() {
    const seconds = passed(), slice = saved.seconds / 10;
    while (run.trail.length < Math.min(10, Math.floor(seconds / slice))) run.trail.push(total());
    if (seconds >= saved.seconds) finish(); else hud();
  }
  function finish() {
    clearInterval(timer);
    judge(settled());
    // A syllable that is already right counts even if the keyboard has not closed it.
    if (textLang() === "ko" && compare(plain(sentence()), plain(box.value)).bad === run.bad) judge(box.value);
    while (run.trail.length < 10) run.trail.push(total());
    run.phase = "over";
    run.speed = speedNow(saved.seconds);
    run.accuracy = accuracyNow();
    // Random keys can hit letters by chance, so a record needs mostly correct typing.
    if (run.speed > (saved.best[bestKey()] || 0) && run.accuracy >= 60) { run.record = true; saved.best[bestKey()] = run.speed; save(); }
    box.blur();
    render();
    $("resultTitle").focus({ preventScroll: true });
    if ($("board").getBoundingClientRect().top < 0) $("board").scrollIntoView({ block: "start" });
    trackTyping("typing_test_complete");
  }

  function hud() {
    const seconds = passed(), target = plain(sentence());
    $("timeLeft").textContent = Math.ceil(saved.seconds - seconds);
    $("liveSpeed").textContent = speedNow(seconds) || "–";
    $("liveAccuracy").textContent = `${accuracyNow()}%`;
    const part = run.phase === "over" ? 0 : Math.min(1, (run.marks || []).filter(Boolean).length / target.length);
    const train = $("train");
    while (train.children.length > run.cars + 2) train.lastChild.remove();
    while (train.children.length < run.cars + 2) train.append(document.createElement("i"));
    [...train.children].forEach((car, index) => { if (index) car.style.setProperty("--full", index <= run.cars ? 1 : part); });
    train.lastChild.hidden = run.phase === "over";
  }
  function drawLine() {
    const target = [...sentence()], marks = run.marks || [], line = $("sentence");
    // Hindi letters join up, so whole words change color there.
    const whole = textLang() === "hi";
    const here = marks.findIndex(mark => !mark), cursor = here < 0 ? marks.length ? target.length : 0 : here;
    const parts = [];
    let index = 0;
    for (const piece of whole ? sentence().split(/( )/) : target) {
      const size = [...piece].length, own = marks.slice(index, index + size);
      const mark = own.includes("bad") ? "bad" : own.length && own.every(Boolean) ? "ok" : "";
      const next = cursor >= index && cursor < index + size;
      parts.push([piece, next ? `${mark} here` : mark]);
      index += size;
    }
    line.replaceChildren();
    for (const [piece, mark] of parts) {
      const last = line.lastChild;
      if (last && last.className === mark && !mark.includes("here")) last.textContent += piece;
      else { const span = document.createElement("span"); span.className = mark; span.textContent = piece; line.append(span); }
    }
    line.lang = $("following").lang = box.lang = textLang();
    $("following").textContent = sentence(1);
  }
  function drawResult() {
    const empty = !run.speed;
    $("resultTitle").textContent = empty ? t("end.empty") : t(run.cars === 1 ? "end.carOne" : "end.cars", { n: run.cars });
    if (!empty && !run.cars) $("resultTitle").textContent = t("app.title");
    $("numbers").hidden = $("graph").hidden = $("sendBtn").hidden = empty;
    $("resultSpeed").textContent = run.speed;
    $("resultUnit").textContent = unit();
    $("resultAccuracy").textContent = `${run.accuracy}%`;
    const best = saved.best[bestKey()];
    $("resultNote").textContent = empty ? "" : run.record ? t("end.record") : best ? t("play.best", { n: `${best} ${unit()}` }) : "";
    const steps = run.trail.map((sum, index) => sum - (run.trail[index - 1] || 0)), top = Math.max(...steps, 1);
    $("graph").replaceChildren(...steps.map(step => { const bar = document.createElement("i"); bar.style.height = `${Math.max(4, 100 * step / top)}%`; return bar; }));
    const half = (from, to) => steps.slice(from, to).reduce((sum, step) => sum + step, 0);
    $("resultTip").textContent = empty ? "" : t(run.accuracy < 92 ? "tip.slow" : half(5, 10) < half(0, 5) * 0.8 ? "tip.fade" : "tip.good");
    const missed = Object.entries(run.missed).sort((a, b) => b[1] - a[1]).slice(0, 4);
    $("missed").hidden = empty || !missed.length;
    $("missedKeys").replaceChildren(...missed.map(([char]) => { const key = document.createElement("kbd"); key.textContent = char; return key; }));
    $("studies").hidden = empty || textLang() !== "en";
    $("share-status").textContent = "";
    $("after").hidden = false;
  }
  function render() {
    const over = run.phase === "over";
    $("texts").hidden = i18n.currentLang === "en";
    document.querySelectorAll("#texts [data-text]").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.text === saved.text)));
    document.querySelectorAll("#times [data-seconds]").forEach(button => {
      button.textContent = t("pick.sec", { n: button.dataset.seconds });
      button.setAttribute("aria-pressed", String(Number(button.dataset.seconds) === saved.seconds));
    });
    $("typing").hidden = over;
    $("result").hidden = !over;
    $("speedUnit").textContent = unit();
    box.placeholder = run.phase === "ready" ? t("play.prompt") : "";
    hud();
    if (over) drawResult(); else drawLine();
  }

  async function shareSpeed() {
    const url = `https://dopabrain.com/typing-speed/?lang=${i18n.currentLang}`, text = t("share.text", { n: `${run.speed} ${unit()}` });
    const native = async () => { if (!navigator.share) return false; await navigator.share({ title: t("app.title"), text, url }); return true; };
    const copy = async () => { try { await navigator.clipboard.writeText(`${text}\n${url}`); $("share-status").textContent = t("share.copied"); return true; } catch (_) { return false; } };
    try {
      const done = matchMedia("(pointer: coarse)").matches ? await native() || await copy() : await copy() || await native();
      if (done) trackTyping("typing_test_share"); else $("share-status").textContent = t("share.error");
    } catch (error) {
      if (error.name !== "AbortError") $("share-status").textContent = t("share.error");
    }
  }

  const themeIcon = () => { $("themeToggle").textContent = root.dataset.theme === "light" ? "🌙" : "☀️"; };
  try { root.dataset.theme = localStorage.getItem("theme") || root.dataset.theme; } catch (_) { /* storage is off */ }
  themeIcon();
  $("themeToggle").addEventListener("click", () => {
    root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
    try { localStorage.setItem("theme", root.dataset.theme); } catch (_) { /* storage is off */ }
    themeIcon();
  });
  const menu = $("langMenu");
  const openMenu = show => { menu.hidden = !show; $("langBtn").setAttribute("aria-expanded", String(show)); };
  $("langBtn").addEventListener("click", () => openMenu(menu.hidden));
  document.addEventListener("click", event => { if (!event.target.closest(".ty-lang")) openMenu(false); });
  function syncLanguage() {
    document.querySelectorAll(".related-card").forEach(link => { link.href = `${link.pathname}?lang=${i18n.currentLang}`; });
    newRun();
  }
  menu.querySelectorAll("button").forEach(button => button.addEventListener("click", async () => {
    await i18n.setLanguage(button.dataset.lang);
    openMenu(false);
    $("langBtn").focus();
    syncLanguage();
  }));

  const mouse = matchMedia("(pointer: fine)").matches;
  const restart = () => { newRun(); box.focus({ preventScroll: true }); };
  box.addEventListener("compositionstart", () => { composing = ""; });
  box.addEventListener("compositionupdate", event => { composing = event.data || ""; });
  box.addEventListener("compositionend", () => { composing = ""; setTimeout(() => { if (box.value) typed(); }); });
  box.addEventListener("input", typed);
  box.addEventListener("paste", event => event.preventDefault());
  box.addEventListener("drop", event => event.preventDefault());
  box.addEventListener("keydown", event => {
    if (event.key !== "Enter" || event.isComposing || event.keyCode === 229) return;
    event.preventDefault();
    if (run.phase !== "running") return;
    if (plain(box.value).length >= plain(sentence()).length * 0.6) { nextLine(); render(); }
  });
  // On a phone the keyboard covers half of the screen, so the sentence moves to the top.
  box.addEventListener("focus", () => { if (!mouse) setTimeout(() => $("board").scrollIntoView({ block: "start", behavior: "smooth" }), 250); });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      if (!menu.hidden) { openMenu(false); $("langBtn").focus(); } else if (run.phase === "running") restart();
      return;
    }
    if (event.ctrlKey || event.metaKey || event.altKey || run.phase === "over" || !menu.hidden) return;
    if ((event.key.length === 1 && event.key !== " " || event.key === "Process") && document.activeElement !== box) box.focus({ preventScroll: true });
  });
  $("board").addEventListener("click", event => { if (run.phase !== "over" && !event.target.closest("button, a")) box.focus({ preventScroll: true }); });
  $("texts").addEventListener("click", event => { const button = event.target.closest("button"); if (button) { saved.text = button.dataset.text; save(); newRun(); } });
  $("times").addEventListener("click", event => { const button = event.target.closest("button"); if (button) { saved.seconds = Number(button.dataset.seconds); save(); newRun(); } });
  $("again").addEventListener("click", restart);
  $("sendBtn").addEventListener("click", shareSpeed);
  document.addEventListener("visibilitychange", () => { if (document.hidden && run.phase === "running") newRun(); });
  document.addEventListener("click", event => { if (event.target.closest(".related-card")) trackTyping("typing_related_click"); });
  window.typing = { get run() { return run; }, compare, strokes, plain, lineDone };

  i18n.init().then(() => {
    syncLanguage();
    if (mouse) box.focus({ preventScroll: true });
    trackTyping("typing_test_view");
  }).finally(() => $("app-loader").remove());
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
})();
