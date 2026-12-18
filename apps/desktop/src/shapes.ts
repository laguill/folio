import type { Point } from "./folio";

export type ShapeKind =
  | "auto"
  | "rectangle"
  | "square"
  | "diamond"
  | "parallelogram"
  | "hexagon"
  | "ellipse"
  | "circle"
  | "triangle"
  | "star"
  | "line"
  | "arrow";

export type DrawnShape = Exclude<ShapeKind, "auto">;

export type ShapeResult = {
  kind: DrawnShape;
  points: Point[];
};

/** An arrow assembled from the current stroke and the strokes immediately before it. */
export type ArrowGroup = {
  points: Point[];
  /** How many previous strokes the arrow replaces. */
  consumed: number;
};

type Bounds = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
};

const MIN_GESTURE = 6;
const ELLIPSE_SEGMENTS = 64;

/**
 * Turns a freehand gesture into clean geometry. `requested` is `auto` for the
 * recogniser, or an explicit shape when the writer wants a deterministic result.
 * Returns `null` when the input is too small or the automatic gesture is not a
 * shape; the caller then keeps the original freehand stroke.
 */
export function recognizeShape(points: Point[], requested: ShapeKind = "auto"): ShapeResult | null {
  if (points.length < 2) return null;
  const box = bounds(points);
  if (Math.max(box.maxX - box.minX, box.maxY - box.minY) < MIN_GESTURE) return null;

  if (requested !== "auto") return build(requested, points);

  const diagonal = Math.hypot(box.maxX - box.minX, box.maxY - box.minY);
  const width = box.maxX - box.minX;
  const height = box.maxY - box.minY;
  const closed =
    Math.max(width, height) >= 12 &&
    distance(points[0], points[points.length - 1]) <= Math.max(8, diagonal * 0.55);

  if (closed) {
    const residual = ellipseResidual(points, box);
    const hull = convexHull(points);
    const ring = hull.length >= 3 ? simplifyClosed(hull, Math.max(2, diagonal * 0.065)) : [];
    const areaRatio =
      width > 0 && height > 0 && ring.length >= 3 ? polygonArea(ring) / (width * height) : 0;

    if (ring.length === 3) {
      return { kind: "triangle", points: polygon(ring, points) };
    }
    if (looksStar(points, ring)) {
      return build("star", points);
    }
    if (ring.length === 4 && areaRatio >= 0.32 && areaRatio <= 0.62) {
      return build("diamond", points);
    }
    if (ring.length === 4 && looksParallelogram(ring)) {
      return build("parallelogram", points);
    }
    if (ring.length === 6 && looksHexagonal(ring, box, areaRatio)) {
      return build("hexagon", points);
    }
    if (
      ((ring.length === 4 || ring.length === 5) && areaRatio >= 0.6) ||
      (ring.length === 6 && areaRatio >= 0.79)
    ) {
      return build(nearSquare(box) ? "square" : "rectangle", points);
    }
    if (ring.length >= 6 && (residual <= 0.13 || (ring.length >= 7 && residual <= 0.25))) {
      return build(nearSquare(box) ? "circle" : "ellipse", points);
    }
  }

  const epsilon = Math.max(2, diagonal * 0.06);
  const simplified = simplify(points, epsilon);
  const arrow = arrowFromGesture(simplified, diagonal);
  if (arrow) return buildArrow(arrow.tail, arrow.tip, points);

  const direct = distance(points[0], points[points.length - 1]);
  if (direct >= MIN_GESTURE && pathLength(points) <= direct * 1.3) {
    return build("line", points);
  }
  return null;
}

/**
 * Assembles an arrow drawn in several strokes: a shaft plus a separate head, in either
 * order, or an outlined arrow whose two parallel shaft sides are followed by its head.
 * Returns null when the recent strokes do not form an arrow.
 */
export function recognizeArrowGroup(
  previous: ReadonlyArray<Point[]>,
  current: Point[],
): ArrowGroup | null {
  if (current.length < 2) return null;

  if (previous.length >= 2) {
    const outline = outlineArrow(
      previous[previous.length - 2],
      previous[previous.length - 1],
      current,
    );
    if (outline) {
      return { points: buildArrow(outline.tail, outline.tip, current).points, consumed: 2 };
    }
  }

  if (previous.length >= 1) {
    const last = previous[previous.length - 1];
    const first = arrowFromLineAndHead(last, current);
    if (first) return { points: buildArrow(first.tail, first.tip, current).points, consumed: 1 };
    const second = arrowFromLineAndHead(current, last);
    if (second) return { points: buildArrow(second.tail, second.tip, current).points, consumed: 1 };
  }
  return null;
}

type EndpointLine = { start: Point; end: Point; length: number };

function straightLine(points: Point[], minimum: number): EndpointLine | null {
  if (points.length < 2) return null;
  const start = points[0];
  const end = points[points.length - 1];
  const length = distance(start, end);
  if (length < minimum) return null;
  if (pathLength(points) > length * 1.25) return null;
  return { start, end, length };
}

function isHeadLike(points: Point[]): boolean {
  if (points.length < 2) return false;
  const span = distance(points[0], points[points.length - 1]);
  return pathLength(points) > span * 1.2;
}

function pointToPolylineDistance(point: Point, line: Point[]): number {
  if (line.length === 1) return distance(point, line[0]);
  let closest = Number.POSITIVE_INFINITY;
  for (let index = 1; index < line.length; index += 1) {
    closest = Math.min(closest, pointToSegmentDistance(point, line[index - 1], line[index]));
  }
  return closest;
}

function pointToSegmentDistance(point: Point, from: Point, to: Point): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return distance(point, from);
  const ratio = Math.min(
    1,
    Math.max(0, ((point.x - from.x) * dx + (point.y - from.y) * dy) / lengthSquared),
  );
  return Math.hypot(point.x - (from.x + ratio * dx), point.y - (from.y + ratio * dy));
}

function forwardTip(
  points: Point[],
  tail: { x: number; y: number },
  ux: number,
  uy: number,
  length: number,
): Point {
  let maximum = Number.NEGATIVE_INFINITY;
  for (const point of points) {
    maximum = Math.max(maximum, (point.x - tail.x) * ux + (point.y - tail.y) * uy);
  }
  let sumX = 0;
  let sumY = 0;
  let count = 0;
  const window = Math.max(2, length * 0.05);
  for (const point of points) {
    const projection = (point.x - tail.x) * ux + (point.y - tail.y) * uy;
    if (projection >= maximum - window) {
      sumX += point.x;
      sumY += point.y;
      count += 1;
    }
  }
  return count > 0 ? { ...points[0], x: sumX / count, y: sumY / count } : points[0];
}

/** Matches a straight shaft with a separate V-shaped or closed head stroke. */
function arrowFromLineAndHead(shaft: Point[], head: Point[]): { tail: Point; tip: Point } | null {
  const line = straightLine(shaft, 24);
  if (!line || !isHeadLike(head)) return null;

  let best: { tail: Point; tip: Point; score: number } | null = null;
  for (const [tail, end] of [
    [line.start, line.end],
    [line.end, line.start],
  ] as const) {
    const length = distance(tail, end);
    const ux = (end.x - tail.x) / length;
    const uy = (end.y - tail.y) / length;
    let minProjection = Number.POSITIVE_INFINITY;
    let maxProjection = Number.NEGATIVE_INFINITY;
    let minPerp = Number.POSITIVE_INFINITY;
    let maxPerp = Number.NEGATIVE_INFINITY;
    for (const point of head) {
      const dx = point.x - tail.x;
      const dy = point.y - tail.y;
      const projection = dx * ux + dy * uy;
      const perpendicular = -dx * uy + dy * ux;
      minProjection = Math.min(minProjection, projection);
      maxProjection = Math.max(maxProjection, projection);
      minPerp = Math.min(minPerp, perpendicular);
      maxPerp = Math.max(maxPerp, perpendicular);
    }
    const nearTip = pointToPolylineDistance(end, head);
    const spread = Math.max(2, length * 0.04);
    if (minProjection < length * 0.35) continue;
    if (maxProjection < length * 0.95) continue;
    if (nearTip > Math.max(20, length * 0.35)) continue;
    if (minPerp > -spread || maxPerp < spread) continue;
    const score = nearTip + (minProjection < length * 0.5 ? 10 : 0);
    if (!best || score < best.score) {
      best = { tail, tip: forwardTip(head, tail, ux, uy, length), score };
    }
  }
  return best ? { tail: best.tail, tip: best.tip } : null;
}

/** Matches two parallel shaft sides followed by a head stroke across their forward ends. */
function outlineArrow(
  first: Point[],
  second: Point[],
  head: Point[],
): { tail: { x: number; y: number }; tip: Point } | null {
  const left = straightLine(first, 18);
  const right = straightLine(second, 18);
  if (!left || !right) return null;
  const headCenter = {
    x: head.reduce((total, point) => total + point.x, 0) / head.length,
    y: head.reduce((total, point) => total + point.y, 0) / head.length,
  };
  const orient = (line: EndpointLine) => {
    const startNear = distance(line.start, headCenter);
    const endNear = distance(line.end, headCenter);
    return startNear < endNear
      ? { back: line.end, front: line.start, length: line.length }
      : { back: line.start, front: line.end, length: line.length };
  };
  const a = orient(left);
  const b = orient(right);
  const aDx = a.front.x - a.back.x;
  const aDy = a.front.y - a.back.y;
  const bDx = b.front.x - b.back.x;
  const bDy = b.front.y - b.back.y;
  const cosine = (aDx * bDx + aDy * bDy) / (a.length * b.length);
  if (cosine < 0.9) return null;

  const tail = {
    x: (a.back.x + b.back.x) / 2,
    y: (a.back.y + b.back.y) / 2,
  };
  const front = {
    x: (a.front.x + b.front.x) / 2,
    y: (a.front.y + b.front.y) / 2,
  };
  const length = distance(tail, front);
  if (length < 20) return null;
  if (distance(a.front, b.front) > Math.max(a.length, b.length) * 0.9) return null;
  const ux = (front.x - tail.x) / length;
  const uy = (front.y - tail.y) / length;

  let minProjection = Number.POSITIVE_INFINITY;
  let maxProjection = Number.NEGATIVE_INFINITY;
  let minPerp = Number.POSITIVE_INFINITY;
  let maxPerp = Number.NEGATIVE_INFINITY;
  for (const point of head) {
    const dx = point.x - tail.x;
    const dy = point.y - tail.y;
    const projection = dx * ux + dy * uy;
    const perpendicular = -dx * uy + dy * ux;
    minProjection = Math.min(minProjection, projection);
    maxProjection = Math.max(maxProjection, projection);
    minPerp = Math.min(minPerp, perpendicular);
    maxPerp = Math.max(maxPerp, perpendicular);
  }
  const spread = Math.max(3, length * 0.08);
  if (minProjection < length * 0.5) return null;
  if (maxProjection < length * 0.95) return null;
  if (minPerp > -spread || maxPerp < spread) return null;
  return { tail, tip: forwardTip(head, tail, ux, uy, length) };
}

/** Builds an explicitly requested shape from the gesture bounds or endpoints. */
function build(kind: DrawnShape, source: Point[]): ShapeResult {
  switch (kind) {
    case "rectangle":
    case "square":
      return { kind, points: rectangle(source, kind === "square") };
    case "diamond":
      return { kind, points: polygon(diamondVertices(bounds(source)), source) };
    case "parallelogram":
      return { kind, points: polygon(parallelogramVertices(bounds(source)), source) };
    case "hexagon":
      return { kind, points: polygon(hexagonVertices(bounds(source)), source) };
    case "ellipse":
    case "circle":
      return { kind, points: ellipse(source, kind === "circle") };
    case "star":
      return { kind, points: polygon(starVertices(bounds(source)), source) };
    case "triangle": {
      const box = bounds(source);
      const vertices = [
        { x: (box.minX + box.maxX) / 2, y: box.minY },
        { x: box.maxX, y: box.maxY },
        { x: box.minX, y: box.maxY },
      ];
      return { kind, points: polygon(vertices, source) };
    }
    case "line":
      return {
        kind,
        points: withTiming([endpoints(source)[0], endpoints(source)[1]], source),
      };
    case "arrow": {
      const [tail, tip] = endpoints(source);
      return buildArrow(tail, tip, source);
    }
  }
}

function rectangle(source: Point[], square: boolean): Point[] {
  const box = bounds(source);
  let { minX, minY, maxX, maxY } = box;
  if (square) {
    const side = Math.max(maxX - minX, maxY - minY);
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    minX = centerX - side / 2;
    maxX = centerX + side / 2;
    minY = centerY - side / 2;
    maxY = centerY + side / 2;
  }
  return withTiming(
    [
      { x: minX, y: minY },
      { x: maxX, y: minY },
      { x: maxX, y: maxY },
      { x: minX, y: maxY },
      { x: minX, y: minY },
    ],
    source,
  );
}

function diamondVertices(box: Bounds): { x: number; y: number }[] {
  const centerX = (box.minX + box.maxX) / 2;
  const centerY = (box.minY + box.maxY) / 2;
  return [
    { x: centerX, y: box.minY },
    { x: box.maxX, y: centerY },
    { x: centerX, y: box.maxY },
    { x: box.minX, y: centerY },
  ];
}

function parallelogramVertices(box: Bounds): { x: number; y: number }[] {
  const width = box.maxX - box.minX;
  const height = box.maxY - box.minY;
  const skew = Math.min(width * 0.22, height * 0.35);
  return [
    { x: box.minX + skew, y: box.minY },
    { x: box.maxX, y: box.minY },
    { x: box.maxX - skew, y: box.maxY },
    { x: box.minX, y: box.maxY },
  ];
}

function hexagonVertices(box: Bounds): { x: number; y: number }[] {
  const centerY = (box.minY + box.maxY) / 2;
  const inset = Math.min((box.maxX - box.minX) * 0.25, (box.maxY - box.minY) * 0.5);
  return [
    { x: box.minX + inset, y: box.minY },
    { x: box.maxX - inset, y: box.minY },
    { x: box.maxX, y: centerY },
    { x: box.maxX - inset, y: box.maxY },
    { x: box.minX + inset, y: box.maxY },
    { x: box.minX, y: centerY },
  ];
}

function starVertices(box: Bounds): { x: number; y: number }[] {
  const inner = 0.42;
  const unit = Array.from({ length: 10 }, (_, index) => {
    const angle = -Math.PI / 2 + (index * Math.PI) / 5;
    const radius = index % 2 === 0 ? 1 : inner;
    return { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius };
  });
  const minX = Math.min(...unit.map((point) => point.x));
  const maxX = Math.max(...unit.map((point) => point.x));
  const minY = Math.min(...unit.map((point) => point.y));
  const maxY = Math.max(...unit.map((point) => point.y));
  const width = maxX - minX;
  const height = maxY - minY;
  return unit.map((point) => ({
    x: box.minX + ((point.x - minX) / width) * (box.maxX - box.minX),
    y: box.minY + ((point.y - minY) / height) * (box.maxY - box.minY),
  }));
}

function ellipse(source: Point[], circle: boolean): Point[] {
  const box = bounds(source);
  let radiusX = (box.maxX - box.minX) / 2;
  let radiusY = (box.maxY - box.minY) / 2;
  if (circle) {
    radiusX = Math.max(radiusX, radiusY);
    radiusY = radiusX;
  }
  const centerX = (box.minX + box.maxX) / 2;
  const centerY = (box.minY + box.maxY) / 2;
  const coordinates = Array.from({ length: ELLIPSE_SEGMENTS + 1 }, (_, index) => {
    const angle = (index / ELLIPSE_SEGMENTS) * Math.PI * 2;
    return {
      x: centerX + Math.cos(angle) * radiusX,
      y: centerY + Math.sin(angle) * radiusY,
    };
  });
  return withTiming(coordinates, source);
}

function polygon(vertices: { x: number; y: number }[], source: Point[]): Point[] {
  return withTiming([...vertices, vertices[0]], source);
}

function buildArrow(
  tail: { x: number; y: number },
  tip: { x: number; y: number },
  source: Point[],
): ShapeResult {
  const length = distance(tail, tip);
  if (length < MIN_GESTURE) return { kind: "line", points: withTiming([tail, tip], source) };
  const head = Math.min(36, Math.max(10, length * 0.22));
  const unitX = (tip.x - tail.x) / length;
  const unitY = (tip.y - tail.y) / length;
  const baseX = tip.x - unitX * head;
  const baseY = tip.y - unitY * head;
  const wing = head * 0.55;
  const coordinates = [
    { x: tail.x, y: tail.y },
    { x: tip.x, y: tip.y },
    { x: baseX - unitY * wing, y: baseY + unitX * wing },
    { x: tip.x, y: tip.y },
    { x: baseX + unitY * wing, y: baseY - unitX * wing },
  ];
  return { kind: "arrow", points: withTiming(coordinates, source) };
}

/**
 * Finds arrowheads drawn in one continuous gesture, either tail -> tip -> wing
 * or the same path with a backtrack through the tip. A plain open line has no
 * repeated point and stays a line.
 */
function arrowFromGesture(
  simplified: Point[],
  diagonal: number,
): { tail: Point; tip: Point } | null {
  const tolerance = Math.max(4, diagonal * 0.12);
  for (let first = 0; first < simplified.length; first += 1) {
    for (let second = first + 2; second < simplified.length; second += 1) {
      if (distance(simplified[first], simplified[second]) > tolerance) continue;
      const tip = simplified[first];
      if (distance(simplified[0], tip) >= diagonal * 0.35) {
        return { tail: simplified[0], tip };
      }
    }
  }

  if (simplified.length === 3) {
    const [tail, tip, wing] = simplified;
    const shaft = distance(tail, tip);
    const headSide = distance(tip, wing);
    if (shaft >= MIN_GESTURE && headSide <= shaft * 0.55) {
      const incoming = Math.atan2(tail.y - tip.y, tail.x - tip.x);
      const outgoing = Math.atan2(wing.y - tip.y, wing.x - tip.x);
      const angle = Math.abs(((incoming - outgoing) * 180) / Math.PI);
      if (angle > 12 && angle < 100) return { tail, tip };
    }
  }
  return null;
}

function endpoints(points: Point[]): [Point, Point] {
  return [points[0], points[points.length - 1]];
}

function bounds(points: Point[]): Bounds {
  let minX = points[0].x;
  let minY = points[0].y;
  let maxX = minX;
  let maxY = minY;
  for (const point of points.slice(1)) {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  }
  return { minX, minY, maxX, maxY };
}

function looksStar(points: Point[], ring: { x: number; y: number }[]): boolean {
  if (ring.length !== 5) return false;
  const center = {
    x: ring.reduce((total, point) => total + point.x, 0) / ring.length,
    y: ring.reduce((total, point) => total + point.y, 0) / ring.length,
  };
  const hullRadii = ring.map((point) => distance(point, center));
  const outer = Math.max(...hullRadii);
  const innerHull = Math.min(...hullRadii);
  if (outer <= 0 || innerHull / outer < 0.78) return false;

  const angles = hullRadii
    .map((_, index) => Math.atan2(ring[index].y - center.y, ring[index].x - center.x))
    .sort((left, right) => left - right);
  let smallestGap = Number.POSITIVE_INFINITY;
  for (let index = 0; index < angles.length; index += 1) {
    const next = index === angles.length - 1 ? angles[0] + Math.PI * 2 : angles[index + 1];
    smallestGap = Math.min(smallestGap, next - angles[index]);
  }
  if (smallestGap < 0.55) return false;

  let smallest = Number.POSITIVE_INFINITY;
  let largest = 0;
  for (const point of points) {
    const radius = distance(point, center);
    smallest = Math.min(smallest, radius);
    largest = Math.max(largest, radius);
  }
  return largest > 0 && smallest / largest <= 0.68;
}

function looksParallelogram(ring: { x: number; y: number }[]): boolean {
  if (ring.length !== 4) return false;
  const edges = ring.map((point, index) => {
    const next = ring[(index + 1) % ring.length];
    return { x: next.x - point.x, y: next.y - point.y, length: distance(point, next) };
  });
  if (edges.some((edge) => edge.length === 0)) return false;
  const parallel = (left: (typeof edges)[number], right: (typeof edges)[number]) =>
    Math.abs(left.x * right.y - left.y * right.x) / (left.length * right.length) <= 0.22;
  if (!parallel(edges[0], edges[2]) || !parallel(edges[1], edges[3])) return false;
  if (
    Math.max(edges[0].length, edges[2].length) / Math.min(edges[0].length, edges[2].length) > 1.7 ||
    Math.max(edges[1].length, edges[3].length) / Math.min(edges[1].length, edges[3].length) > 1.7
  ) {
    return false;
  }
  const horizontal = edges.map((edge) => Math.abs(edge.y) <= Math.abs(edge.x) * 0.25);
  if (horizontal.filter(Boolean).length !== 2 || horizontal[0] !== horizontal[2]) return false;
  return edges
    .filter((_, index) => !horizontal[index])
    .every((edge) => {
      const slant = Math.abs(edge.x) / Math.abs(edge.y);
      return slant >= 0.22 && slant <= 1.5;
    });
}

function looksHexagonal(ring: { x: number; y: number }[], box: Bounds, areaRatio: number): boolean {
  if (ring.length !== 6 || areaRatio < 0.55 || areaRatio > 0.88) return false;
  const expected = hexagonVertices(box);
  const scale = Math.max(box.maxX - box.minX, box.maxY - box.minY);
  if (scale <= 0) return false;
  const used = new Set<number>();
  let total = 0;
  for (const point of ring) {
    let best = Number.POSITIVE_INFINITY;
    let bestIndex = -1;
    expected.forEach((vertex, index) => {
      if (used.has(index)) return;
      const deviation = distance(point, vertex);
      if (deviation < best) {
        best = deviation;
        bestIndex = index;
      }
    });
    if (bestIndex < 0) return false;
    used.add(bestIndex);
    total += best;
  }
  return total / ring.length <= scale * 0.18;
}

function nearSquare(box: Bounds): boolean {
  const width = box.maxX - box.minX;
  const height = box.maxY - box.minY;
  return Math.abs(width - height) / Math.max(width, height) <= 0.22;
}

/** Standard deviation of the normalized radius around the bounding-box ellipse. */
function ellipseResidual(points: Point[], box: Bounds): number {
  const radiusX = (box.maxX - box.minX) / 2;
  const radiusY = (box.maxY - box.minY) / 2;
  if (radiusX <= 0 || radiusY <= 0) return Number.POSITIVE_INFINITY;
  const centerX = (box.minX + box.maxX) / 2;
  const centerY = (box.minY + box.maxY) / 2;
  const radii = points.map((point) =>
    Math.hypot((point.x - centerX) / radiusX, (point.y - centerY) / radiusY),
  );
  const mean = radii.reduce((total, value) => total + value, 0) / radii.length;
  const variance = radii.reduce((total, value) => total + (value - mean) ** 2, 0) / radii.length;
  return Math.sqrt(variance);
}

/** Convex hull of the gesture, clockwise without repeating the first point. */
function convexHull(points: Point[]): Point[] {
  const sorted = [...points].sort((left, right) => left.x - right.x || left.y - right.y);
  const unique = sorted.filter(
    (point, index) => index === 0 || distance(point, sorted[index - 1]) > 1e-6,
  );
  if (unique.length <= 2) return unique;

  const cross = (origin: Point, left: Point, right: Point) =>
    (left.x - origin.x) * (right.y - origin.y) - (left.y - origin.y) * (right.x - origin.x);
  const lower: Point[] = [];
  for (const point of unique) {
    while (
      lower.length >= 2 &&
      cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0
    ) {
      lower.pop();
    }
    lower.push(point);
  }
  const upper: Point[] = [];
  for (const point of [...unique].reverse()) {
    while (
      upper.length >= 2 &&
      cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0
    ) {
      upper.pop();
    }
    upper.push(point);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/** RDP simplification of a closed hull ring, keeping no duplicated closing vertex. */
function simplifyClosed(ring: Point[], epsilon: number): Point[] {
  const simplified = simplify([...ring, ring[0]], epsilon);
  return simplified.slice(0, -1);
}

function polygonArea(ring: Point[]): number {
  let twice = 0;
  for (let index = 0; index < ring.length; index += 1) {
    const current = ring[index];
    const next = ring[(index + 1) % ring.length];
    twice += current.x * next.y - next.x * current.y;
  }
  return Math.abs(twice) / 2;
}

function pathLength(points: Point[]): number {
  let length = 0;
  for (let index = 1; index < points.length; index += 1) {
    length += distance(points[index - 1], points[index]);
  }
  return length;
}

function distance(left: { x: number; y: number }, right: { x: number; y: number }): number {
  return Math.hypot(left.x - right.x, left.y - right.y);
}

/** Ramer-Douglas-Peucker simplification, iterative to keep the stack shallow. */
function simplify(points: Point[], epsilon: number): Point[] {
  if (points.length <= 2) return [...points];
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];

  while (stack.length > 0) {
    const [first, last] = stack.pop() as [number, number];
    let farthest = 0;
    let index = first;
    for (let candidate = first + 1; candidate < last; candidate += 1) {
      const deviation = perpendicularDistance(points[candidate], points[first], points[last]);
      if (deviation > farthest) {
        farthest = deviation;
        index = candidate;
      }
    }
    if (farthest > epsilon && index > first) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }

  return points.filter((_, index) => keep[index] === 1);
}

function perpendicularDistance(point: Point, from: Point, to: Point): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) return distance(point, from);
  return Math.abs(dy * point.x - dx * point.y + to.x * from.y - to.y * from.x) / Math.hypot(dx, dy);
}

/** Copies pressure and tilt from the gesture and spreads timestamps in order. */
function withTiming(coordinates: { x: number; y: number }[], source: Point[]): Point[] {
  const first = source[0];
  const last = source[source.length - 1];
  const span = Math.max(0, last.time_us - first.time_us);
  const pressure = source.reduce((total, point) => total + point.pressure, 0) / source.length;
  const denominator = Math.max(1, coordinates.length - 1);
  return coordinates.map((coordinate, index) => ({
    x: coordinate.x,
    y: coordinate.y,
    pressure,
    tilt_x: first.tilt_x,
    tilt_y: first.tilt_y,
    time_us: first.time_us + Math.round((span * index) / denominator),
  }));
}
