export const $ = (id) => document.getElementById(id);

/** Creates an element. `html` is only ever given trusted text from our own tables. */
export function el(tag, { html, text, data, on, ...attributes } = {}, children = []) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (data) Object.assign(node.dataset, data);
  if (html !== undefined) node.innerHTML = html;
  if (text !== undefined) node.textContent = text;
  if (on) for (const [event, handler] of Object.entries(on)) node.addEventListener(event, handler);
  node.append(...children);
  return node;
}

export const press = (node, on) => node.setAttribute('aria-pressed', String(!!on));

/** Marks the pressed button among siblings that carry data-<key>. */
export function pressOnly(container, key, value) {
  for (const node of container.querySelectorAll(`[data-${key}]`)) press(node, node.dataset[key] === String(value));
}

/** Updates an input without disturbing what the user is typing in it. */
export function setValue(input, value) {
  if (document.activeElement !== input && input.value !== String(value)) input.value = value;
}
