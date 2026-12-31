// VibeBoss 0.1.117 replaces the mount on storage updates. A refresh may
// arrive before the old request reports its failure.
const MAX_WAIT = 10000;

export function saveOnRefresh() {
  let watchesStorage;
  let generation = 0;
  let lastWrite = -1;
  const waiting = new Set();
  const timers = new Set();
  let online,
    wake,
    offlineAt,
    paused = 0,
    uncertain;
  const now = () => (offlineAt ?? performance.now()) - paused;

  // Count only connected time. A request can start while the host is holding it.
  function timeout(fn, ms) {
    const expires = now() + ms;
    let handle;
    const resume = () => {
      clearTimeout(handle);
      if (offlineAt === undefined)
        handle = setTimeout(() => {
          timers.delete(resume);
          fn();
        }, expires - now());
    };
    timers.add(resume);
    resume();
    return () => {
      timers.delete(resume);
      clearTimeout(handle);
    };
  }
  function connection(method) {
    if (method === "ui/notifications/vibeboss-disconnected" && offlineAt === undefined) {
      offlineAt = performance.now();
      online = new Promise((resolve) => {
        wake = resolve;
      });
    } else if (method === "ui/notifications/vibeboss-reconnected" && offlineAt !== undefined) {
      paused += performance.now() - offlineAt;
      offlineAt = undefined;
      wake();
      online = wake = undefined;
    } else return false;
    for (const resume of timers) resume();
    return true;
  }

  // Only editor updates opt in. Keep the sent snapshot, even if the user
  // typed more before the connection dropped. A failed read leaves it intact.
  async function update({ target, read, write, matches, accept }) {
    const { id, projectId, expectedRevision } = target;
    if (uncertain) {
      const previous = uncertain;
      if (
        previous.id === id &&
        previous.projectId === projectId &&
        previous.expectedRevision === expectedRevision
      ) {
        const data = await read({ id, projectId });
        const item = data.doc ?? data.board;
        if (data.missing) throw Error("conflict");
        if (item?.id !== id || data.projectId !== projectId || !Number.isInteger(item.revision))
          throw Error("read");
        if (item.revision !== expectedRevision) {
          if (item.revision < expectedRevision || !previous.matches(data)) throw Error("conflict");
          uncertain = undefined;
          return previous.accept(data);
        }
      }
      uncertain = undefined;
    }
    uncertain = { ...target, matches, accept };
    const data = await write();
    accept(data);
    uncertain = undefined;
  }

  async function save(operation) {
    return run("save", async () => {
      for (;;) {
        try {
          return await operation();
        } catch (error) {
          // A dropped RPC may fail before reconnection. Keep the draft pending
          // and recheck the original snapshot before attempting another write.
          if (!online || !uncertain) throw error;
          await online;
        }
      }
    });
  }

  function wait(ms) {
    return new Promise((resolve) => {
      const cancel = timeout(() => finish(false), ms);
      function finish(refreshed) {
        cancel();
        waiting.delete(finish);
        resolve(refreshed);
      }
      waiting.add(finish);
    });
  }
  async function run(kind, operation, reconnecting) {
    const read = kind === "read";
    const deadline = now() + MAX_WAIT;
    if (!read) {
      if (!watchesStorage) return operation();
      if (lastWrite === generation) await wait(MAX_WAIT);
      lastWrite = -1;
    }
    for (;;) {
      const started = generation;
      let cancel;
      try {
        if (read) {
          const remaining = deadline - now();
          if (remaining <= 0) throw Error("timeout");
          return await Promise.race([
            operation(),
            new Promise((_, reject) => {
              cancel = timeout(() => reject(Error("timeout")), remaining);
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
        const remaining = deadline - now();
        if (remaining <= 0) throw error;
        if (started === generation) {
          reconnecting?.();
          if (!(await wait(remaining))) throw error;
        }
      } finally {
        cancel?.();
      }
    }
  }
  return {
    connection,
    timeout,
    update,
    forget() {
      uncertain = undefined;
    },
    refreshed(surface, startsWithList) {
      generation++;
      watchesStorage ??= surface === "side" || (surface === "panel" && startsWithList);
      for (const finish of waiting) finish(true);
    },
    save,
    create: (writeOnce) => run("create", writeOnce),
    read: (readTarget, reconnecting) => run("read", readTarget, reconnecting),
  };
}
