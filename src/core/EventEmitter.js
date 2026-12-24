/** Minimal publish/subscribe bus. `on` returns an unsubscribe function. */
export class EventEmitter {
  constructor() {
    this._listeners = new Map();
  }

  on(event, callback) {
    if (!this._listeners.has(event)) this._listeners.set(event, new Set());
    this._listeners.get(event).add(callback);
    return () => this._listeners.get(event).delete(callback);
  }

  emit(event, payload) {
    const callbacks = this._listeners.get(event);
    if (!callbacks) return;
    for (const callback of [...callbacks]) {
      try {
        callback(payload);
      } catch (err) {
        console.error(`Error in "${event}" listener:`, err);
      }
    }
  }
}
