import { describe, expect, it } from "vitest";
import { parseDay } from "../src/sun.js";
import { area, bearing, clipConvex, place, sampleHome, type Home, type Vec } from "../twin/home.js";
import { roomDays, shaftsAt, sunClock, toPlan } from "../twin/sunlight.js";

/** One square room, 4 × 4 m, with one window in the wall that faces `facing` degrees. */
function box(facing: number, lat = 59.33): Home {
  return {
    format: "hometwin/0.1",
    // Plan up is the window's side; north turns it to face where asked.
    site: { lat, lon: 18.07, timeZone: "Europe/Stockholm", north: -facing, horizon: 0 },
    level: { height: 2.6 },
    walls: [
      { id: "s", a: [0, 0], b: [4, 0], thickness: 0.3, height: 2.6 },
      { id: "e", a: [4, 0], b: [4, 4], thickness: 0.3, height: 2.6 },
      { id: "n", a: [4, 4], b: [0, 4], thickness: 0.3, height: 2.6 },
      { id: "w", a: [0, 4], b: [0, 0], thickness: 0.3, height: 2.6 },
    ],
    openings: [{ id: "o", wall: "n", kind: "window", offset: 2, width: 1.4, sill: 0.8, head: 2.1 }],
    rooms: [{ id: "r", name: "Room", kind: "living", outline: [[0, 0], [4, 0], [4, 4], [0, 4]] }],
  };
}
const fmt = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;

describe("the compass", () => {
  it("turns plan up to the bearing set by north", () => {
    expect(bearing([0, 1], 0)).toBeCloseTo(0);
    expect(bearing([0, 1], 90)).toBeCloseTo(270); // north is to the right of up, so up looks west
    expect(bearing([1, 0], 0)).toBeCloseTo(90);
  });
  it("finds where each window of the sample flat looks", () => {
    const home = sampleHome();
    const o4 = place(home, home.openings.find((o) => o.id === "o4")!)!;
    expect(o4.room?.name).toBe("Living room");
    expect(o4.outer).toBe(true);
    expect(o4.facing).toBeCloseTo(200);
    const inner = place(home, home.openings.find((o) => o.id === "o11")!)!;
    expect(inner.outer).toBe(false);
  });
});

describe("clipping", () => {
  it("cuts an L-shaped room with a square", () => {
    const L: Vec[] = [[0, 0], [2, 0], [2, 1], [1, 1], [1, 2], [0, 2]];
    expect(area(clipConvex(L, [[0.5, 0.5], [3, 0.5], [3, 3], [0.5, 3]]))).toBeCloseTo(1.25 - 0.5 * 0.5 + 0.25, 5);
  });
});

describe("the sun through a window", () => {
  const midsummer = parseDay("2026-06-21");
  const midwinter = parseDay("2026-12-21");

  it("puts the sun in the south at noon in Stockholm", () => {
    const home = box(180);
    const sun = sunClock(midsummer, home);
    const [x, y, up] = toPlan(sun(13 * 60 + 10), home.site.north); // about solar noon in summer time
    expect(up).toBeGreaterThan(0.78); // 54° at midsummer
    expect(y).toBeGreaterThan(0); // plan up is south here
    expect(Math.abs(x)).toBeLessThan(0.1);
  });

  it("gives a south window sun around noon in winter, and the most sun in spring", () => {
    const winter = roomDays(box(180), midwinter)[0]!;
    expect(winter.minutes).toBeGreaterThan(4 * 60);
    expect(winter.spans[0]![0]).toBeLessThan(12 * 60);
    expect(winter.spans.at(-1)![1]).toBeGreaterThan(13 * 60);
  });

  it("gives a north window no sun in winter, and morning and evening sun at midsummer", () => {
    expect(roomDays(box(0), midwinter)[0]!.minutes).toBe(0);
    const summer = roomDays(box(0), midsummer)[0]!;
    expect(summer.spans.length).toBe(2);
    expect(summer.spans[0]![1]).toBeLessThan(9 * 60);
    expect(summer.spans[1]![0]).toBeGreaterThan(18 * 60);
  });

  it("gives an east window the morning and a west window the evening", () => {
    const east = roomDays(box(90), midsummer)[0]!;
    const west = roomDays(box(270), midsummer)[0]!;
    expect(east.spans[0]![0]).toBeLessThan(5 * 60);
    expect(east.spans.at(-1)![1]).toBeLessThan(13 * 60 + 30);
    expect(west.spans[0]![0]).toBeGreaterThan(12 * 60 + 30);
    expect(fmt(west.spans.at(-1)![1])).toMatch(/^2[12]:/);
  });

  it("shuts out the sun under the skyline", () => {
    const south = box(180);
    const city = { ...south, site: { ...south.site, horizon: 20 } };
    expect(roomDays(city, midwinter)[0]!.minutes).toBe(0); // the winter sun never reaches 8° here
    const east = box(90);
    const eastCity = { ...east, site: { ...east.site, horizon: 20 } };
    expect(roomDays(eastCity, midsummer)[0]!.minutes).toBeLessThan(roomDays(east, midsummer)[0]!.minutes - 60);
  });

  it("lights some floor in spring, and lands on the back wall in winter", () => {
    expect(roomDays(box(180), midwinter)[0]!.peak).toBe(0); // 7° high: the light runs 6 m, past the room
    const r = roomDays(box(180), parseDay("2026-03-20"))[0]!;
    expect(r.peak).toBeGreaterThan(0.5);
    expect(r.peak).toBeLessThanOrEqual(16);
  });

  it("ends a low winter beam on the back wall, and a spring beam on the floor", () => {
    const home = box(180);
    const winter = shaftsAt(home, toPlan(sunClock(midwinter, home)(12 * 60 + 10), home.site.north));
    expect(winter.length).toBe(1);
    for (const [, y, z] of winter[0]!.to) {
      expect(y).toBeCloseTo(0.15, 5); // the inner face of the wall across the room
      expect(z).toBeGreaterThan(0.2);
    }
    const spring = shaftsAt(home, toPlan(sunClock(parseDay("2026-03-20"), home)(12 * 60 + 10), home.site.north));
    expect(spring[0]!.to.some(([, , z]) => z === 0)).toBe(true);
  });

  it("lets a beam run on through an open door, and stops it at a solid wall", () => {
    const home = sampleHome();
    const day = parseDay("2026-12-17");
    const shafts = shaftsAt(home, toPlan(sunClock(day, home)(12 * 60), home.site.north));
    // The balcony door's light crosses the living room and goes on through the door to the hall.
    const balcony = shafts.find((s) => s.from.every(([x]) => x > 2.9 && x < 4.1))!;
    expect(balcony.to.some(([, y]) => y < 3.3)).toBe(true);
    // The windows' light stops on the wall between the living room and the bedroom, above the floor.
    const window = shafts.find((s) => s.from.every(([x]) => x > 0.9 && x < 2.7))!;
    for (const [, y, z] of window.to) {
      expect(y).toBeCloseTo(3.46, 2);
      expect(z).toBeGreaterThan(0.2);
    }
  });

  it("gives every room of the sample flat a day without throwing", () => {
    const days = roomDays(sampleHome(), midsummer);
    expect(days.map((d) => d.room.name)).toContain("Kitchen");
    expect(days.find((d) => d.room.name === "Bathroom")!.minutes).toBe(0);
    expect(days.find((d) => d.room.name === "Living room")!.minutes).toBeGreaterThan(6 * 60);
  });
});

describe("rooms from walls", async () => {
  const { faces, findRoom, interiorPoint } = await import("../twin/rooms.js");
  it("finds each room of the sample flat from a click inside it", () => {
    const home = sampleHome();
    for (const r of home.rooms) {
      const found = findRoom(home.walls, interiorPoint(r.outline));
      expect(found, r.name).not.toBeNull();
      expect(area(found!)).toBeCloseTo(area(r.outline), 5);
    }
    expect(faces(home.walls).length).toBe(home.rooms.length);
  });
  it("finds nothing outside the walls, and ignores a loose wall end", () => {
    const home = sampleHome();
    expect(findRoom(home.walls, [-1, -1])).toBeNull();
    const walls = [...home.walls, { id: "x", a: [1, 1] as Vec, b: [2, 1] as Vec, thickness: 0.1, height: 2.6 }];
    expect(area(findRoom(walls, [0.5, 0.5])!)).toBeCloseTo(3 * 3.4, 5);
  });
  it("puts a point inside an L-shaped room", () => {
    const L: Vec[] = [[0, 0], [4, 0], [4, 1], [1, 1], [1, 4], [0, 4]];
    const p = interiorPoint(L);
    expect(p[0] > 0 && p[1] > 0 && (p[0] < 1 || p[1] < 1)).toBe(true);
  });
});

describe("where room names go", async () => {
  const { labelPoint, roomAround, inside } = await import("../twin/home.js");
  it("puts the name of an L-shaped room in its wide leg, well inside", () => {
    const L: Vec[] = [[0, 0], [6, 0], [6, 1], [1, 1], [1, 3], [0, 3]];
    const p = labelPoint(L);
    expect(inside(p, L)).toBe(true);
    expect(p[1]).toBeLessThan(1); // the 6 m leg along the bottom, not the 3 m one
    expect(p[0]).toBeGreaterThan(0.4);
  });
  it("finds the middle of the sample hall and how much room is round it", () => {
    const hall = sampleHome().rooms.find((r) => r.name === "Hall")!;
    const p = labelPoint(hall.outline);
    expect(inside(p, hall.outline)).toBe(true);
    const r = roomAround(p, hall.outline);
    expect(r.across).toBeGreaterThan(2);
    expect(r.up).toBeGreaterThan(2);
  });
});
