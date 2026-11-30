import DOMPurify from 'dompurify';

let hooked = false;

function installHooks(): void {
  if (hooked) return;
  hooked = true;
  // Links inside a diagram must never be able to reach back into the app
  // window or leak the address of a private diagram.
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName?.toLowerCase() === 'a') {
      node.setAttribute('target', '_blank');
      node.setAttribute('rel', 'noopener noreferrer nofollow');
    }
  });
}

/**
 * Sanitises an SVG string from Mermaid and returns it as a detached element.
 *
 * Mermaid already runs in `securityLevel: 'strict'`; this is the independent
 * second check required before anything is inserted into the page. Scripts,
 * event-handler attributes, `javascript:` URLs, <iframe>, <object> and
 * <embed> are removed. `foreignObject` is allowed because Mermaid uses it for
 * text labels.
 */
export function sanitizeSvg(svgSource: string): SVGSVGElement | null {
  installHooks();
  const body = DOMPurify.sanitize(svgSource, {
    ADD_TAGS: ['foreignObject'],
    ADD_ATTR: ['dominant-baseline'],
    HTML_INTEGRATION_POINTS: { foreignobject: true },
    FORBID_TAGS: [
      'script',
      'iframe',
      'object',
      'embed',
      'form',
      'base',
      'meta',
      'link',
    ],
    RETURN_DOM: true,
  });
  const svg = body.querySelector('svg');
  if (!svg) return null;
  return document.importNode(svg, true) as unknown as SVGSVGElement;
}
