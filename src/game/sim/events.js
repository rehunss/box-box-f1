export function createSimEventBus(maxHistory = 64) {
  let nextId = 1;
  let pending = [];
  const history = [];

  function emit(type, payload = {}, time = 0) {
    const safePayload =
      payload && typeof payload === 'object' ? { ...payload } : {};
    const event = {
      ...safePayload,
      id: nextId,
      type,
      time: Number.isFinite(time) ? time : 0,
      payload: safePayload,
    };
    nextId += 1;
    pending.push(event);
    history.push(event);
    if (history.length > maxHistory) {
      history.splice(0, history.length - maxHistory);
    }
    return event;
  }

  function drain() {
    if (pending.length === 0) return [];
    const batch = pending;
    pending = [];
    return batch;
  }

  function peekRecent(limit = 10) {
    const n = Math.max(0, Math.floor(limit));
    if (n === 0) return [];
    return history.slice(-n);
  }

  function clear() {
    pending = [];
    history.length = 0;
  }

  return {
    emit,
    drain,
    peekRecent,
    clear,
  };
}
