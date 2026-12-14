import type { Point } from "./folio";

export type ShapeKind =
  | "auto"
  | "rectangle"
  | "square"
  | "ellipse"
  | "circle"
  | "triangle"
  | "line"
  | "arrow";

export type DrawnShape = Exclude<ShapeKind, "auto">;

export type ShapeResult = {
  kind: DrawnShape;
  points: Point[];
};

export const SHAPE_LABELS: Record<DrawnShape, string> = {
  rectangle: "Rectangle",
  square: "Square",
  ellipse: "Ellipse",
  circle: "Circle",
  triangle: "Triangle",
  line: "Line",
  arrow: "Arrow",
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
  const epsilon = Math.max(2, diagonal * 0.06);
  const closed = distance(points[0], points[points.length - 1]) <= Math.max(14, diagonal * 0.28);
  const simplified = simplify(points, epsilon);

  if (closed) {
    const corners = withoutClosingPoint(simplified, epsilon * 1.5);
    if (corners.length === 3) {
      return {
        kind: "triangle",
        points: polygon(corners, points),
      };
    }
    if (corners.length === 4 && looksRectangular(corners, box, diagonal)) {
      return build(nearSquare(box) ? "square" : "rectangle", points);
    }
    if (corners.length >= 4) {
      return build(nearSquare(box) ? "circle" : "ellipse", points);
    }
    return null;
  }

  const arrow = arrowFromGesture(simplified, diagonal);
  if (arrow) return buildArrow(arrow.tail, arrow.tip, points);

  const direct = distance(points[0], points[points.length - 1]);
  if (direct >= MIN_GESTURE && pathLength(points) <= direct * 1.3) {
    return build("line", points);
  }
  return null;
}

/** Builds an explicitly requested shape from the gesture bounds or endpoints. */
function build(kind: DrawnShape, source: Point[]): ShapeResult {
  switch (kind) {
    case "rectangle":
    case "square":
      return { kind, points: rectangle(source, kind === "square") };
    case "ellipse":
    case "circle":
      return { kind, points: ellipse(source, kind === "circle") };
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

function buildArrow(tail: Point, tip: Point, source: Point[]): ShapeResult {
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

function nearSquare(box: Bounds): boolean {
  const width = box.maxX - box.minX;
  const height = box.maxY - box.minY;
  return Math.abs(width - height) / Math.max(width, height) <= 0.22;
}

function looksRectangular(corners: Point[], box: Bounds, diagonal: number): boolean {
  const tolerance = Math.max(4, diagonal * 0.2);
  return corners.every(
    (point) =>
      (Math.abs(point.x - box.minX) <= tolerance || Math.abs(point.x - box.maxX) <= tolerance) &&
      (Math.abs(point.y - box.minY) <= tolerance || Math.abs(point.y - box.maxY) <= tolerance),
  );
}

function withoutClosingPoint(points: Point[], tolerance: number): Point[] {
  if (points.length > 1 && distance(points[0], points[points.length - 1]) <= tolerance) {
    return points.slice(0, -1);
  }
  return points;
}

function pathLength(points: Point[]): number {
  let length = 0;
  for (let index = 1; index < points.length; index += 1) {
    length += distance(points[index - 1], points[index]);
  }
  return length;
}

function distance(left: Point, right: Point): number {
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
