// VibeBoss 0.1.117 retires mounts subscribed to storage on every storage update.
// Subsequent writes share the existing save queue and read the latest draft when released.
export function saveOnRefresh() {
  let watchesStorage;
  let generation = 0;
  let lastWrite = -1;
  let resume;
  function wait(ms) {
    return new Promise((resolve) => {
      const timer = setTimeout(() => finish(false), ms);
      function finish(refreshed) {
        clearTimeout(timer);
        resume = undefined;
        resolve(refreshed);
      }
      resume = () => finish(true);
    });
  }
  return {
    refreshed(surface, startsWithList) {
      // A panel opened from a chat card gets one document and no revision updates.
      watchesStorage ??= surface === "side" || (surface === "panel" && startsWithList);
      generation++;
      resume?.();
    },
    async save(writeLatest) {
      if (!watchesStorage) return writeLatest();
      const deadline = performance.now() + 10000;
      if (lastWrite === generation) await wait(10000);
      lastWrite = -1;
      for (;;) {
        const started = generation;
        try {
          const result = await writeLatest();
          lastWrite = started;
          return result;
        } catch (error) {
          // Only a refusal is safe to replay. The notification may precede the error.
          const remaining = deadline - performance.now();
          if (error.message !== "denied" || remaining <= 0) throw error;
          if (started === generation && !(await wait(remaining))) throw error;
        }
      }
    },
  };
}
