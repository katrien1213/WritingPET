// A progress bar in discrete pieces: filled means finished, with no partial state.
const segmentBar = {
  // Each segment is { weight, done, title }; weight sets its relative width.
  draw(bar, segments, summary) {
    bar.setAttribute('role', 'img');
    bar.setAttribute('aria-label', summary);
    bar.replaceChildren(...segments.map(({ weight = 1, done, title }) => {
      const segment = document.createElement('i');
      segment.className = 'segment';
      segment.classList.toggle('is-done', Boolean(done));
      segment.style.flexGrow = String(weight);
      if (title) segment.title = title;
      return segment;
    }));
  },
};
