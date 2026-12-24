/** Entry point: wires the editor to the 3D view and the interface. */
import { Editor } from './editor/Editor.js';
import { PRESETS, PRESET_ALIASES } from './editor/presets.js';
import { SceneView } from './scene/SceneView.js';
import { Workspace } from './ui/Workspace.js';
import { Panel } from './ui/Panel.js';
import { bindShortcuts } from './ui/shortcuts.js';
import { $ } from './ui/dom.js';

const editor = new Editor();
const scene = new SceneView($('stage'), editor, { marquee: $('marquee'), readout: $('readout') });
const workspace = new Workspace(editor);
const panel = new Panel(editor);
bindShortcuts(editor, scene);

// Many changes can arrive in one frame (a drag, for example); draw the interface once.
let queued = false;
const render = () => {
  queued = false;
  workspace.render();
  panel.render();
};
editor.on('change', () => {
  if (queued) return;
  queued = true;
  requestAnimationFrame(render);
});

/** ?preset=benzene&mode=build. `demo` and the older preset and mode names still work. */
function openFromUrl() {
  const params = new URLSearchParams(location.search);
  const wanted = (params.get('preset') || params.get('demo') || '').toLowerCase();
  const id = PRESET_ALIASES[wanted] || wanted;
  editor.loadPreset(PRESETS.some((p) => p.id === id) ? id : 'ch4');
  const tool = { orbit: 'select', build: 'build', box: 'box' }[params.get('mode')];
  if (tool) editor.setTool(tool);
  editor.history.clear();
}

try {
  editor.light = localStorage.getItem('chemorbital-theme') === 'light';
} catch { /* storage may be blocked */ }
openFromUrl();
render();

/** For the browser console. */
window.app = { editor, scene, render };
