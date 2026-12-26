import { createIcons, icons } from 'lucide';

export function $(selector, root = document) {
  return root.querySelector(selector);
}

export function $$(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

export function icon(name) {
  const iconName = name || 'circle';
  return `<svg aria-hidden="true" data-lucide="${iconName}" class="lucide-icon"></svg>`;
}

export function refreshIcons(root = document) {
  createIcons({
    icons,
    root,
    attrs: {
      width: 18,
      height: 18,
      stroke: 'currentColor',
      'stroke-width': 2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
  });
}
