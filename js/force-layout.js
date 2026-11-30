// A small force-directed layout. Nodes carry x, y, vx, vy and an optional
// fx, fy while pinned by a drag; links carry source and target node objects.
const forceLayout = (() => {
  const VELOCITY_DECAY = 0.6;
  const GRAVITY = 0.05;
  const VERTICAL_GRAVITY = 0.14; // panels are wider than tall, so the layout should be too
  const MAX_REPEL_DISTANCE_SQUARED = 400 * 400;
  const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
  const SETTLE_TICKS = 300;
  const SETTLE_COOLING = 0.977;

  function repel(nodes, strength, alpha) {
    for (let i = 0; i < nodes.length; i += 1) {
      for (let j = i + 1; j < nodes.length; j += 1) {
        const a = nodes[i];
        const b = nodes[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let distanceSquared = dx * dx + dy * dy;
        if (distanceSquared > MAX_REPEL_DISTANCE_SQUARED) continue;
        if (distanceSquared === 0) {
          dx = 0.1 + i * 0.01;
          dy = 0.1 + j * 0.01;
          distanceSquared = dx * dx + dy * dy;
        }
        const force = (strength * alpha) / distanceSquared;
        a.vx -= dx * force;
        a.vy -= dy * force;
        b.vx += dx * force;
        b.vy += dy * force;
      }
    }
  }

  function degreeWithin(links) {
    const degree = new Map();
    links.forEach(({ source, target }) => {
      degree.set(source, (degree.get(source) || 0) + 1);
      degree.set(target, (degree.get(target) || 0) + 1);
    });
    return degree;
  }

  // Hubs barely move and leaves do most of the travelling, which keeps
  // clusters from being dragged about by their most connected member.
  function attract(links, degree, distance, alpha) {
    links.forEach(({ source, target }) => {
      const sourceDegree = degree.get(source);
      const targetDegree = degree.get(target);
      const dx = target.x + target.vx - source.x - source.vx || 0.01;
      const dy = target.y + target.vy - source.y - source.vy || 0.01;
      const length = Math.hypot(dx, dy);
      const pull = ((length - distance) / length) * (alpha / Math.min(sourceDegree, targetDegree));
      const targetShare = sourceDegree / (sourceDegree + targetDegree);
      target.vx -= dx * pull * targetShare;
      target.vy -= dy * pull * targetShare;
      source.vx += dx * pull * (1 - targetShare);
      source.vy += dy * pull * (1 - targetShare);
    });
  }

  function integrate(nodes, alpha) {
    nodes.forEach((node) => {
      node.vx -= node.x * GRAVITY * alpha;
      node.vy -= node.y * VERTICAL_GRAVITY * alpha;
      if (node.fx != null) {
        node.x = node.fx;
        node.y = node.fy;
        node.vx = 0;
        node.vy = 0;
        return;
      }
      node.vx *= VELOCITY_DECAY;
      node.vy *= VELOCITY_DECAY;
      node.x += node.vx;
      node.y += node.vy;
    });
  }

  function tick(nodes, links, alpha, { repel: strength, distance }) {
    repel(nodes, strength, alpha);
    attract(links, degreeWithin(links), distance, alpha);
    integrate(nodes, alpha);
  }

  function scatter(nodes) {
    nodes.forEach((node, index) => {
      const radius = 12 * Math.sqrt(index + 0.5);
      node.x = radius * Math.cos(index * GOLDEN_ANGLE);
      node.y = radius * Math.sin(index * GOLDEN_ANGLE);
      node.vx = 0;
      node.vy = 0;
    });
  }

  function settle(nodes, links, settings) {
    let alpha = 1;
    for (let step = 0; step < SETTLE_TICKS; step += 1) {
      tick(nodes, links, alpha, settings);
      alpha *= SETTLE_COOLING;
    }
  }

  return { tick, scatter, settle };
})();
