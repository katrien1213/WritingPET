// A textarea does not expose where its text sits on screen, so these measure
// an invisible copy laid out with identical metrics.
const textMeasure = (() => {
  const COPIED_STYLES = ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'wordSpacing', 'lineHeight', 'tabSize', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'];

  function withMirror(textarea, measure) {
    const computed = getComputedStyle(textarea);
    const mirror = document.createElement('div');
    COPIED_STYLES.forEach((name) => { mirror.style[name] = computed[name]; });
    Object.assign(mirror.style, {
      position: 'absolute',
      top: '0',
      left: '-9999px',
      visibility: 'hidden',
      boxSizing: 'border-box',
      width: `${textarea.clientWidth}px`,
      whiteSpace: 'pre-wrap',
      overflowWrap: 'break-word',
    });
    mirror.textContent = `${textarea.value}​`; // keeps a trailing line measurable
    document.body.append(mirror);
    const result = measure(mirror.firstChild, mirror.getBoundingClientRect(), computed);
    mirror.remove();
    return result;
  }

  function charRect(node, offset) {
    const range = document.createRange();
    range.setStart(node, offset);
    range.setEnd(node, offset + 1);
    return range.getBoundingClientRect();
  }

  // Where a sticker could go: the start of every visual line, plus the end.
  // Each y is measured from the top of the textarea's content.
  function lineBoundaries(textarea) {
    return withMirror(textarea, (node, box, computed) => {
      const lines = [];
      let lastTop = null;
      let bottom = parseFloat(computed.paddingTop);
      for (const { index } of textarea.value.matchAll(/\S+/g)) {
        const rect = charRect(node, index);
        if (lastTop === null || rect.top > lastTop + 1) {
          lines.push({ offset: index, y: rect.top - box.top });
          lastTop = rect.top;
        }
        bottom = rect.bottom - box.top;
      }
      lines.push({ offset: textarea.value.length, y: bottom });
      return lines;
    });
  }

  // Viewport position just below a character offset, kept within the textarea.
  function pointAt(textarea, offset) {
    const box = textarea.getBoundingClientRect();
    const local = withMirror(textarea, (node, mirrorBox) => {
      const rect = charRect(node, Math.max(0, offset - 1));
      return { x: rect.right - mirrorBox.left, y: rect.bottom - mirrorBox.top };
    });
    return {
      x: Math.min(box.right, box.left + local.x),
      y: Math.max(box.top, Math.min(box.bottom, box.top + local.y - textarea.scrollTop)),
    };
  }

  return { lineBoundaries, pointAt };
})();
