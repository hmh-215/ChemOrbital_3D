/**
 * HistoryService
 * Manages the undo / redo snapshot stack for molecular states (up to maxSnapshots reversals).
 * Supports continuous changes (e.g. slider drags) where a single snapshot is captured at drag start.
 */
export class HistoryService {
  /**
   * @param {Object} options
   * @param {number} [options.maxSnapshots=3]
   * @param {Function} [options.getSnapshot]
   * @param {Function} [options.restoreSnapshot]
   * @param {Function} [options.onChanged]
   */
  constructor({ maxSnapshots = 3, getSnapshot = null, restoreSnapshot = null, onChanged = null } = {}) {
    this.maxSnapshots = maxSnapshots;
    this.getSnapshot = getSnapshot;
    this.restoreSnapshot = restoreSnapshot;
    this.onChanged = onChanged;

    this.undoStack = [];
    this.redoStack = [];
    this.isRestoring = false;
    this.isContinuousChange = false;
  }

  get canUndo() {
    return this.undoStack.length > 0;
  }

  get canRedo() {
    return this.redoStack.length > 0;
  }

  pushUndoSnapshot() {
    if (this.isRestoring || this.isContinuousChange) return;
    if (typeof this.getSnapshot !== 'function') return;
    const snapshot = this.getSnapshot();
    this.undoStack.push(snapshot);
    if (this.undoStack.length > this.maxSnapshots) {
      this.undoStack.shift();
    }
    this.redoStack = [];
    this._notify();
  }

  beginContinuousChange() {
    if (this.isContinuousChange || this.isRestoring) return;
    this.pushUndoSnapshot();
    this.isContinuousChange = true;
  }

  endContinuousChange() {
    this.isContinuousChange = false;
    this._notify();
  }

  undo() {
    if (this.undoStack.length === 0) return false;
    if (typeof this.getSnapshot !== 'function' || typeof this.restoreSnapshot !== 'function') return false;

    const current = this.getSnapshot();
    const target = this.undoStack.pop();
    this.redoStack.push(current);
    if (this.redoStack.length > this.maxSnapshots) {
      this.redoStack.shift();
    }

    this.isRestoring = true;
    try {
      this.restoreSnapshot(target);
    } finally {
      this.isRestoring = false;
    }
    this._notify();
    return true;
  }

  redo() {
    if (this.redoStack.length === 0) return false;
    if (typeof this.getSnapshot !== 'function' || typeof this.restoreSnapshot !== 'function') return false;

    const current = this.getSnapshot();
    const target = this.redoStack.pop();
    this.undoStack.push(current);
    if (this.undoStack.length > this.maxSnapshots) {
      this.undoStack.shift();
    }

    this.isRestoring = true;
    try {
      this.restoreSnapshot(target);
    } finally {
      this.isRestoring = false;
    }
    this._notify();
    return true;
  }

  clear() {
    this.undoStack = [];
    this.redoStack = [];
    this.isContinuousChange = false;
    this.isRestoring = false;
    this._notify();
  }

  _notify() {
    if (typeof this.onChanged === 'function') {
      this.onChanged({ canUndo: this.canUndo, canRedo: this.canRedo });
    }
  }
}
