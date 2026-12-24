/* Shares a list of tasks between all processor cores.
   In the script:  if (isMainThread) results = await run(__filename, tasks); else serve(work);
   where work(task) returns that task's result. */
const { Worker, isMainThread, parentPort } = require('worker_threads');
const os = require('os');

function run(file, tasks) {
  return new Promise((resolve, reject) => {
    const results = [], workers = [];
    let next = 0, finished = 0;
    const give = (w) => { if (next < tasks.length) { w.postMessage({ i: next, task: tasks[next] }); next++; } };
    for (let k = 0; k < Math.min(os.cpus().length, tasks.length); k++) {
      const w = new Worker(file);
      workers.push(w);
      w.on('error', reject);
      w.on('message', ({ i, result }) => {
        results[i] = result;
        if (++finished < tasks.length) return give(w);
        workers.forEach((x) => x.terminate());
        resolve(results);
      });
      give(w);
    }
  });
}
function serve(work) {
  parentPort.on('message', ({ i, task }) => parentPort.postMessage({ i, result: work(task) }));
}
module.exports = { run, serve, isMainThread };
