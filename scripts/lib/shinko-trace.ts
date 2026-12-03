/** A station on the archived trace, in metres, decimal degrees and metres above sea level. */
type Station = [distance: number, lat: number, lon: number, ground: number];
export interface TracedRoad { id: string; lengthM: number; stations: Station[] }
export interface ShinkoTrace {
  /** Progress from the starting grid on the existing course, in whole 5 m stations. */
  joinFrom: number;
  joinTo: number;
  points: { lat: number; lon: number; ground: number; originalProgress?: number }[];
}

/** Replace only the pier between the two joins. Measure distance along the yard aisles before
 * sampling them. The road beyond the second bridge keeps its geography and shifts by the
 * difference in length; the separate station map carries its authored scenery along with it. */
export function traceShinkoPier(road: TracedRoad, start: number, trace: ShinkoTrace) {
  const from = start + trace.joinFrom, to = start + trace.joinTo;
  const first = road.stations[from / 5], last = road.stations[to / 5];
  if (!first || !last || to <= from || trace.points.length < 2) throw new Error('Invalid Shinkō trace joins');
  const path: Station[] = [first], stationMap: [number, number][] = [[trace.joinFrom, trace.joinFrom]];
  const rad = Math.PI / 180, earth = 6371008.8;
  for (const point of [...trace.points, { lat: last[1], lon: last[2], ground: last[3], originalProgress: trace.joinTo }]) {
    const [distance, lat, lon] = path.at(-1)!;
    const dx = (point.lon - lon) * Math.cos((lat + point.lat) * rad / 2), dy = point.lat - lat;
    const next = distance + Math.hypot(dx, dy) * rad * earth;
    if (!(next > distance) || !Number.isFinite(point.ground)) throw new Error('Invalid Shinkō control point');
    path.push([next, point.lat, point.lon, point.ground]);
    if (point.originalProgress !== undefined) {
      if (!(point.originalProgress > stationMap.at(-1)![0])) throw new Error('Unordered Shinkō scenery anchor');
      stationMap.push([point.originalProgress, next - start]);
    }
  }

  const end = path.at(-1)![0], delta = end - to;
  const stations = road.stations.slice(0, from / 5 + 1);
  let leg = 0;
  for (let s = from + 5; s <= road.stations.at(-1)![0] + delta; s += 5) {
    let a: Station, b: Station, distance: number;
    if (s <= end) {
      while (path[leg + 1]![0] < s) leg++;
      a = path[leg]!; b = path[leg + 1]!; distance = s;
    } else {
      distance = s - delta;
      const index = Math.min(road.stations.length - 2, Math.floor(distance / 5));
      a = road.stations[index]!; b = road.stations[index + 1]!;
    }
    const t = (distance - a[0]) / (b[0] - a[0]);
    stations.push([s, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t]);
  }
  return { revised: { ...road, stations, lengthM: road.lengthM + delta }, stationMap };
}
