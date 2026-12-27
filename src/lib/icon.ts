import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

/** Renders a lucide icon component to inline SVG markup for static Astro pages. */
export function iconSvg(component: any, size = 22, strokeWidth = 1.8): string {
  if (!component) return '';
  return renderToStaticMarkup(
    createElement(component, { size, strokeWidth, 'aria-hidden': true, focusable: false })
  );
}
