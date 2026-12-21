// 画面を作る側。PCと同じ Python のコードを動かす
import { loadPyodide } from './pyodide-314.0.8/pyodide.mjs';
let phone;
const ready = (async () => {
  const [py, app] = await Promise.all([loadPyodide({ indexURL: new URL('./pyodide-314.0.8/', self.location.href).href }),
    fetch('app-732394195a87.zip').then(r => { if (!r.ok) throw Error('アプリを読み込めません'); return r.arrayBuffer(); })]);
  py.unpackArchive(app, 'zip', { extractDir: '/home/pyodide' });
  phone = py.runPython('from eventtracker.phone import Phone\nPhone()');
})();
let turn = ready;
onmessage = e => {
  const { id, fn, args } = e.data;
  turn = turn.catch(() => {}).then(async () => {
    await ready;
    postMessage({ id, ok: JSON.parse(phone[fn](...args)) });
  }).catch(x => postMessage({ id, error: String(x && x.message || x).trim().split('\n').pop().slice(0, 300) }));
};
