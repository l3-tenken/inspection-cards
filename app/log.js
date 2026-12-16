// 動作の記録 (ログ)。iPad では開発ツールを見られないので、端末の localStorage に残し、ホームの「動作の記録」で見られるようにする。
// 止まったまま iPad を再起動しても残るよう、1 件ごとにすぐ保存する。
// 点検表のファイル名・シート名は記録しない (会社の資料を AI などに渡さないため。拡張子と大きさだけ)
const KEY = 'activityLog';
const MAX = 300; // 古いものから消す

let entries = null;
function load() {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; }
}

const pad = (n, w = 2) => String(n).padStart(w, '0');
function stamp(d) {
  return `${d.getMonth() + 1}/${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`;
}

/** 1 件記録する */
export function log(msg) {
  entries ??= load();
  entries.push(`${stamp(new Date())} ${msg}`);
  if (entries.length > MAX) entries.splice(0, entries.length - MAX);
  try { localStorage.setItem(KEY, JSON.stringify(entries)); } catch {}
}

export const readLog = () => (entries ??= load()).slice();
export function clearLog() {
  entries = [];
  try { localStorage.removeItem(KEY); } catch {}
}

const errText = (e) => `${e?.name || 'Error'}: ${e?.message || e}`;

/**
 * 時間のかかる処理を記録する (開始・終了・かかった時間)。終わらないときは 5 秒・30 秒・2 分で「終わらない」を残す。
 * quiet: 開始は記録せず、1 秒以上かかったとき・失敗したときだけ記録する (ホームの表示など、よく通る処理)
 */
export async function logStep(name, fn, { quiet = false } = {}) {
  const t0 = performance.now();
  const ms = () => Math.round(performance.now() - t0);
  if (!quiet) log(`${name}: 開始`);
  const timers = [5, 30, 120].map((s) => setTimeout(() => log(`${name}: ${s} 秒たっても終わらない`), s * 1000));
  try {
    const r = await fn();
    if (!quiet || ms() >= 1000) log(`${name}: 終了 (${ms()} ms)`);
    return r;
  } catch (e) {
    log(`${name}: 失敗 (${ms()} ms) ${errText(e)}`);
    throw e;
  } finally {
    timers.forEach(clearTimeout);
  }
}

/** アプリ全体の出来事 (起動・裏に回った/戻った・通信の有無・拾われなかったエラー) を記録し始める */
export function startLogging() {
  const sw = 'serviceWorker' in navigator ? (navigator.serviceWorker.controller ? 'SW あり' : 'SW なし') : 'SW 非対応';
  log(`起動 (${navigator.onLine ? 'オンライン' : 'オフライン'}, ${sw}) ${navigator.userAgent}`);
  document.addEventListener('visibilitychange', () => log(`画面: ${document.visibilityState === 'visible' ? '表に出た' : '裏に回った'}`));
  window.addEventListener('pageshow', (e) => { if (e.persisted) log('画面: 保存されていた状態から再開'); });
  window.addEventListener('pagehide', () => log('画面: 閉じる/離れる'));
  window.addEventListener('online', () => log('通信: オンライン'));
  window.addEventListener('offline', () => log('通信: オフライン'));
  window.addEventListener('error', (e) => log(`エラー: ${e.message} (${(e.filename || '').split('/').pop()}:${e.lineno})`));
  window.addEventListener('unhandledrejection', (e) => log(`エラー (未処理): ${errText(e.reason)}`));
}
