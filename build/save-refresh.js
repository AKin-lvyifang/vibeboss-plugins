// VibeBoss 0.1.117 replaces the mount on storage updates. A refresh may
// arrive before the old request reports its failure.
const MAX_WAIT = 10000;

export function saveOnRefresh() {
  let watchesStorage;
  let generation = 0;
  let lastWrite = -1;
  const waiting = new Set();
  function wait(ms) {
    return new Promise((resolve) => {
      const timer = setTimeout(() => finish(false), ms);
      function finish(refreshed) {
        clearTimeout(timer);
        waiting.delete(finish);
        resolve(refreshed);
      }
      waiting.add(finish);
    });
  }
  async function run(kind, operation, reconnecting) {
    const read = kind === "read";
    const deadline = performance.now() + MAX_WAIT;
    if (!read) {
      if (!watchesStorage) return operation();
      if (lastWrite === generation) await wait(MAX_WAIT);
      lastWrite = -1;
    }
    for (;;) {
      const started = generation;
      let timer;
      try {
        if (read) {
          const remaining = deadline - performance.now();
          if (remaining <= 0) throw Error("timeout");
          return await Promise.race([
            operation(),
            new Promise((_, reject) => {
              timer = setTimeout(() => reject(Error("timeout")), remaining);
            }),
          ]);
        }
        const result = await operation();
        lastWrite = started;
        return result;
      } catch (error) {
        // A stopped write might already have committed. Never replay creation.
        if (kind === "create" || (error.message !== "denied" && !(read && error.message === "stopped")))
          throw error;
        const remaining = deadline - performance.now();
        if (remaining <= 0) throw error;
        if (started === generation) {
          reconnecting?.();
          if (!(await wait(remaining))) throw error;
        }
      } finally {
        clearTimeout(timer);
      }
    }
  }
  return {
    refreshed(surface, startsWithList) {
      generation++;
      watchesStorage ??= surface === "side" || (surface === "panel" && startsWithList);
      for (const finish of waiting) finish(true);
    },
    save: (writeLatest) => run("save", writeLatest),
    create: (writeOnce) => run("create", writeOnce),
    read: (readTarget, reconnecting) => run("read", readTarget, reconnecting),
  };
}
