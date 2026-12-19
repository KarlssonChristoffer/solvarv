// The solvarv clock as a watch face, drawn after the web clock. A 24-hour dial: noon at the top,
// midnight at the bottom, the day running clockwise. The whole face is the glass: the sky
// overhead, taken from the web clock's own shader. Near the edge the sky goes dark, and a thin line
// there is today's light, orange at the horizon and gold toward noon, violet at night. The sun
// blooms on it at the hour.

import Toybox.Activity;
import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.Position;
import Toybox.System;
import Toybox.Time;
import Toybox.Time.Gregorian;
import Toybox.WatchUi;
import Toybox.Weather;

class SolvarvView extends WatchUi.WatchFace {
    // The web clock's colours, read off its picture.
    const BACK = 0x07080F;
    const BAND = 0x121013;
    const NIGHT = 0x5A5076;
    const HORIZON_GLOW = 0xFF8959;
    const NOON_GLOW = 0xFFD59B;
    const HIGH_GLOW = 0xFFECCB;
    const MARKS = 0x8C8C96;

    // Where things are on a 454 px face, from the middle out.
    const R_COMPASS = 185;
    const R_SECONDS = 199;
    const R_LINE = 210; // the day's light, and the sun on it
    const R_LABELS = 220;
    const R_WINDOW = 205; // the sky in the glass, as the web clock's window: the horizon at 0.9 of it

    // In always-on mode everything moves a few pixels each minute, so no pixel stays lit for long.
    const SHIFT = [[-3, 0], [0, 3], [3, 0], [0, -3]];

    var asleep as Boolean = false;

    // Worked out once a minute.
    var key as String = "";
    var sun as Array = [];
    var next as String = "";
    var up as Double = 0.0d;
    var morning as Boolean = true;
    var sunAngle as Double = 0.0d;
    // The moon and the sun over the place: east, north and up, and for the moon how it is lit.
    var moonSky as Array<Double> = [0.0d, 0.0d, -1.0d, 0.0d];
    var sunSky as Array<Double> = [0.0d, 0.0d, -1.0d];
    var place as Array<Double>? = null;
    var stored as Array<Double>? = null;
    // The sun's height through the day, every 10 minutes, worked out once a day.
    var dayKey as String = "";
    var heights as Array<Double> = [];
    // The glass and what is written on it, drawn once a minute and kept.
    var face = null;
    var faceKey as String = "";
    var glassId = null;
    var glassTone as Symbol = :high;
    var glass = null;
    var sunBitmap = null;
    var glow = null;
    // The compass heading shown, in degrees, eased toward the watch's own; null without one.
    var heading as Double? = null;
    // The weather, read once a minute: what the glass shows, and the temperature.
    var weatherMin as Number = -1;
    var sky as Symbol = :clear;
    var warmth as String = "";
    var over = null;
    var overShown as Symbol? = null;
    var shadows as Array = [null, null, null, null, null, null, null, null, null, null, null];
    var glowShown as Symbol? = null;
    var moonShown = null;
    var moonBitmap = null;
    var fonts as Dictionary = {};

    function initialize() {
        WatchFace.initialize();
    }

    function onLayout(dc as Graphics.Dc) as Void {
        fonts = {
            :time => WatchUi.loadResource(Rez.Fonts.Time),
            :line => WatchUi.loadResource(Rez.Fonts.Line),
            :lineShadow => WatchUi.loadResource(Rez.Fonts.LineShadow),
            :compass => WatchUi.loadResource(Rez.Fonts.Compass),
        };
        sunBitmap = WatchUi.loadResource(Rez.Drawables.Sun);
    }

    function onEnterSleep() as Void {
        asleep = true;
        WatchUi.requestUpdate();
    }

    function onExitSleep() as Void {
        asleep = false;
        WatchUi.requestUpdate();
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var settings = System.getDeviceSettings();
        var dim = (asleep || forcedDim()) && (settings has :requiresBurnInProtection) && settings.requiresBurnInProtection;
        var moment = Time.now().add(new Time.Duration(offset()));
        var clock = Time.Gregorian.info(moment, Time.FORMAT_SHORT);
        var secs = moment.value().toDouble();
        var since = clock.hour * 3600 + clock.min * 60 + clock.sec;
        var start = secs - since; // local midnight, in seconds since 1970
        var minute = since / 60.0d;
        var w = dc.getWidth();
        var cx = w / 2;
        var cy = dc.getHeight() / 2;
        var time = timeText(clock);
        place = locate();
        if (clock.min != weatherMin) {
            weatherMin = clock.min as Number;
            readWeather(moment, settings);
        }

        if (dc has :setAntiAlias) {
            dc.setAntiAlias(true);
        }
        dc.setColor(dim ? Graphics.COLOR_BLACK : BACK, dim ? Graphics.COLOR_BLACK : BACK);
        dc.clear();

        if (place == null) {
            // Until the watch knows where it is there is no sunrise or sunset to show, but the
            // dial and a daylit glass are drawn all the same, lit from the top.
            if (!dim) {
                if (!("waiting" + sky).equals(faceKey) || face == null) {
                    faceKey = "waiting" + sky;
                    up = 10.0d;
                    sunAngle = 0.0d;
                    drawFace(w, dc.getHeight());
                }
                if (face != null) {
                    dc.drawBitmap(0, 0, face);
                }
                drawCompass(dc, cx, cy, true);
            }
            drawDate(dc, cx, cy, clock, dim);
            drawTime(dc, cx, cy, time, dim);
            drawLine(dc, cx, cy, "waiting for a position", dim);
            return;
        }
        var lat = (place as Array<Double>)[0];
        var lon = (place as Array<Double>)[1];
        var now = start + "," + clock.hour + ":" + clock.min + "," + lat + "," + lon + "," + sky;
        if (!now.equals(key)) {
            key = now;
            sun = Sun.day(start, lat, lon, Sun.HORIZON);
            next = Sun.ahead(start, minute, lat, lon);
            up = Sun.altitude(secs, lat, lon);
            morning = Sun.half(Sun.position(secs, lon)[1]) < 0;
            sunAngle = minute / 4.0d + 180;
            moonSky = Sun.moonSky(secs, lat, lon);
            sunSky = Sun.sunSky(secs, lat, lon);
            var today = start + "," + lat + "," + lon;
            if (!today.equals(dayKey)) {
                dayKey = today;
                heights = [];
                for (var i = 0; i <= 144; i++) {
                    heights.add(Sun.altitude(start + i * 600, lat, lon));
                }
            }
        }

        if (dim) {
            var s = SHIFT[clock.min % 4];
            cx += s[0];
            cy += s[1];
            drawLight(dc, cx, cy, true);
            drawSun(dc, cx, cy, minute, true);
            drawMoon(dc, cx, cy, 0.0d, true);
            drawDate(dc, cx, cy, clock, true);
            drawTime(dc, cx, cy, time, true);
            drawLine(dc, cx, cy, next, true);
            return;
        }

        if (!key.equals(faceKey) || face == null) {
            faceKey = key;
            drawFace(w, dc.getHeight());
        }
        if (face != null) {
            dc.drawBitmap(0, 0, face);
        }
        var turn = heading == null ? 0.0d : heading;
        drawShine(dc, cx, cy, turn);
        drawMoon(dc, cx, cy, turn, false);
        drawCompass(dc, cx, cy, true);
        drawSun(dc, cx, cy, minute, false);
        drawSecond(dc, cx, cy, clock.sec);
        drawDate(dc, cx, cy, clock, false);
        drawTime(dc, cx, cy, time, false);
        drawLine(dc, cx, cy, next, false);
    }

    //! Everything that changes at most once a minute, into a bitmap kept for the redraws between.
    function drawFace(w as Number, h as Number) as Void {
        if (face == null) {
            face = Graphics.createBufferedBitmap({:width => w, :height => h});
        }
        var bitmap = face instanceof Graphics.BufferedBitmapReference ? face.get() : face;
        if (bitmap == null) {
            return;
        }
        var dc = bitmap.getDc();
        if (dc has :setAntiAlias) {
            dc.setAntiAlias(true);
        }
        var cx = w / 2;
        var cy = h / 2;
        dc.setColor(BACK, BACK);
        dc.clear();

        // The glass: the sky overhead, as the web clock shows it at about this height of the sun,
        // under cloud when the weather says so.
        var tone = up < -9 ? :night : up < -3 ? (morning ? :duskAm : :dusk) : up < 3 ? (morning ? :goldenAm : :golden) : up < 12 ? :low : :high;
        var cloudy = sky == :cloudy || sky == :rain || sky == :snow || sky == :fog;
        var id = tone;
        var rez = {
            :night => Rez.Drawables.GlassNight, :dusk => Rez.Drawables.GlassDusk, :duskAm => Rez.Drawables.GlassDuskAm,
            :golden => Rez.Drawables.GlassGolden, :goldenAm => Rez.Drawables.GlassGoldenAm, :low => Rez.Drawables.GlassLow, :high => Rez.Drawables.GlassHigh,
        };
        if (cloudy) {
            rez = {
                :night => Rez.Drawables.GlassNightCloudy, :dusk => Rez.Drawables.GlassDuskCloudy, :duskAm => Rez.Drawables.GlassDuskAmCloudy,
                :golden => Rez.Drawables.GlassGoldenCloudy, :goldenAm => Rez.Drawables.GlassGoldenAmCloudy, :low => Rez.Drawables.GlassLowCloudy,
                :high => Rez.Drawables.GlassHighCloudy,
            };
        }
        var picture = rez[tone];
        if (tone == :night && sky == :partly) {
            picture = Rez.Drawables.GlassNightPartly;
        }
        if (picture != glassId) {
            glassId = picture;
            glass = null;
            glass = WatchUi.loadResource(picture);
        }
        glassTone = cloudy ? :cloudy : id;
        if (glass != null) {
            dc.drawBitmap(0, 0, glass);
        }
        // What falls in front of it.
        var falls = sky == :rain || sky == :snow || sky == :fog ? sky : null;
        if (falls != overShown) {
            overShown = falls;
            over = null;
            if (falls != null) {
                over = WatchUi.loadResource({:rain => Rez.Drawables.WeatherRain, :snow => Rez.Drawables.WeatherSnow, :fog => Rez.Drawables.WeatherFog}[falls]);
            }
        }
        if (over != null) {
            dc.drawBitmap(0, 0, over);
        }

        // The day's light and its labels, on the dark outer part of the sky. The sun's own light
        // goes on top with the rest of what moves, in drawShine().
        drawLight(dc, cx, cy, false);
        drawMarks(dc, cx, cy);
    }

    //! N, E, S and W round the glass. When the watch has a compass heading they turn with it, so N
    //! points north; without one they stand still, N at the top. East is on the left of north:
    //! the glass looks up at the sky, so it is the sky's compass seen from below.
    function drawCompass(dc as Graphics.Dc, cx as Number, cy as Number, awake as Boolean) as Void {
        var turn = 0.0d;
        var info = awake ? Activity.getActivityInfo() : null;
        var h = info != null ? info.currentHeading : null;
        var fake = fakeHeading();
        if (fake != null) {
            h = Math.toRadians(fake);
        }
        if (h != null) {
            var want = Math.toDegrees(h).toDouble();
            // Halfway to the new heading each second, the short way round: steadier than raw readings.
            if (heading == null) {
                heading = want;
            } else {
                var d = Sun.wrap(want - heading + 180, 360.0d) - 180;
                heading = Sun.wrap(heading + d * 0.6, 360.0d);
            }
            turn = heading;
        } else {
            heading = null;
        }
        var letters = ["N", "W", "S", "E"];
        dc.setColor(0xB4B9CC, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; i < 4; i++) {
            var a = (i * 90 + turn) * Sun.RAD;
            dc.drawText(cx + R_COMPASS * Math.sin(a), cy - R_COMPASS * Math.cos(a), fonts[:compass], letters[i],
                Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        }
    }

    //! All light falls from one lamp, as on the web clock: the sun, or after dark the moon where it
    //! stands in the sky. It lights the sky around it.
    function drawShine(dc as Graphics.Dc, cx as Number, cy as Number, turn as Double) as Void {
        if (!(Graphics has :createColor) || !(dc has :setFill)) {
            return;
        }
        var full = (1 + Math.cos(moonSky[3])) / 2;
        var veiled = sky == :cloudy || sky == :rain || sky == :snow || sky == :fog;
        var lamp = at(cx, cy, R_LINE, sunAngle * 4 - 720);
        if (up < -5) {
            var moon = moonSpot(cx, cy, turn);
            if (moon == null) {
                return;
            }
            lamp = [moon[0], moon[1]];
        }
        if (veiled) {
            // Behind cloud the light comes through soft.
            if (glow != null && up > -5) {
                dc.drawBitmap(lamp[0] - 124, lamp[1] - 124, glow);
            }
            return;
        }
        // The glow round the lamp, over the edge and into the glass. The moon lights the sky only
        // gently, and a thin moon hardly at all.
        var glowId = up < -5 ? (full > 0.6 ? :moon : :moonFaint) : up < 8 ? :low : up < 20 ? :mid : :high;
        if (glowId != glowShown) {
            glowShown = glowId;
            glow = null;
            glow = WatchUi.loadResource({:moon => Rez.Drawables.GlowMoon, :moonFaint => Rez.Drawables.GlowMoonfaint,
                :low => Rez.Drawables.GlowLow, :mid => Rez.Drawables.GlowMid, :high => Rez.Drawables.GlowHigh}[glowId]);
        }
        if (glow != null && (up > -5 || full > 0.2)) {
            dc.drawBitmap(lamp[0] - 124, lamp[1] - 124, glow);
        }
    }

    //! The second, as a light running round just inside the day's light once a minute with a tail behind it,
    //! as on the web clock. Shown while the watch is awake; asleep it would only cost power.
    function drawSecond(dc as Graphics.Dc, cx as Number, cy as Number, sec as Number) as Void {
        if (!(dc has :setFill)) {
            return;
        }
        var head = sec * 6;
        for (var k = 0; k < 18; k++) {
            var a = 90 - head + k * 3;
            var fade = Math.pow(1 - k / 18.0, 2);
            dc.setPenWidth(k < 2 ? 4 : 3);
            tint(dc, argb(k < 2 ? 0xFFFFFF : 0xD8E0FF, 0.95 * fade));
            dc.drawArc(cx, cy, R_SECONDS, Graphics.ARC_COUNTER_CLOCKWISE, a, a + 3);
        }
    }

    //! Draws with a see-through colour from here on: filled shapes and lines both.
    function tint(dc as Graphics.Dc, colour as Number) as Void {
        dc.setFill(colour);
        dc.setStroke(colour);
    }

    //! A colour with how much of it shows, 0 to 1.
    function argb(colour as Number, alpha as Numeric) as Number {
        var a = (alpha * 255).toNumber();
        a = a < 0 ? 0 : a > 255 ? 255 : a;
        return Graphics.createColor(a, (colour >> 16) & 0xFF, (colour >> 8) & 0xFF, colour & 0xFF);
    }

    //! The day's light as a line along the edge, every ten minutes coloured by how high the sun is then.
    function drawLight(dc as Graphics.Dc, cx as Number, cy as Number, dim as Boolean) as Void {
        if (heights.size() < 145) {
            return;
        }
        // A soft glow under the daylight first, then the line itself.
        for (var pass = dim ? 1 : 0; pass < 2; pass++) {
            for (var i = 0; i < 144; i++) {
                var h = (heights[i] + heights[i + 1]) / 2;
                var colour;
                var pen;
                if (h < Sun.DUSK) {
                    if (pass == 0) {
                        continue;
                    }
                    colour = dim ? 0x241F30 : NIGHT;
                    pen = dim ? 1 : 2;
                } else if (h < Sun.HORIZON) {
                    if (pass == 0) {
                        continue;
                    }
                    colour = mix(NIGHT, 0xB0604A, (h - Sun.DUSK) / (Sun.HORIZON - Sun.DUSK));
                    pen = dim ? 1 : 2;
                    if (dim) {
                        colour = mix(0x000000, colour, 0.5);
                    }
                } else {
                    colour = h < 18 ? mix(HORIZON_GLOW, NOON_GLOW, h / 18) : mix(NOON_GLOW, HIGH_GLOW, clamp((h - 18) / 30));
                    pen = dim ? 3 : 5;
                    if (pass == 0) {
                        colour = mix(BAND, colour, 0.3);
                        pen = 10;
                    } else if (dim) {
                        colour = mix(0x000000, colour, 0.6);
                    }
                }
                dc.setColor(colour, Graphics.COLOR_TRANSPARENT);
                dc.setPenWidth(pen);
                var from = 90 - (i * 10 / 4.0 + 180);
                dc.drawArc(cx, cy, R_LINE, Graphics.ARC_CLOCKWISE, from, from - 2.7);
            }
        }
    }

    //! Hour marks on the outer edge, and the hours at the quarters and the sunrise and sunset written
    //! along the band, as on the web clock. An hour gives way to a sunrise or sunset near it.
    function drawMarks(dc as Graphics.Dc, cx as Number, cy as Number) as Void {
        if (!(dc has :drawRadialText) || !(Graphics has :getVectorFont)) {
            return;
        }
        var font = Graphics.getVectorFont({:face => ["RobotoRegular", "Roboto"], :size => 14});
        if (font == null) {
            return;
        }
        var labels = [];
        if (sun.size() >= 2 && sun[0] != null) {
            labels.add([sun[0], "sunrise " + clockText(sun[0])]);
        }
        if (sun.size() >= 2 && sun[1] != null) {
            labels.add([sun[1], "sunset " + clockText(sun[1])]);
        }
        var named = labels.size();
        for (var q = 0; q < 4; q++) {
            var m = q * 360;
            var free = true;
            for (var i = 0; i < named; i++) {
                if (gap(labels[i][0] / 4.0, m / 4.0) < 28) {
                    free = false;
                }
            }
            if (gap(sunAngle, m / 4.0 + 180) < 16) {
                free = false;
            }
            if (free) {
                labels.add([m, q == 0 ? "24" : (q * 6).toString()]);
            }
        }
        dc.setColor(MARKS, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; i < labels.size(); i++) {
            var m = labels[i][0];
            var angle = 90 - (m / 4.0 + 180);
            // Upright both ways: clockwise over the top, the other way round along the bottom.
            var top = Math.cos((m / 4.0 + 180) * Sun.RAD) > 0;
            dc.drawRadialText(cx, cy, font, labels[i][1], Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER, angle, R_LABELS,
                top ? Graphics.RADIAL_TEXT_DIRECTION_CLOCKWISE : Graphics.RADIAL_TEXT_DIRECTION_COUNTER_CLOCKWISE);
        }
    }

    //! The sun on its track, at the hour. Under the horizon it is a dark ball with a thin warm edge,
    //! as on the web clock, still showing the hour; the edge cools as the sun goes deeper.
    function drawSun(dc as Graphics.Dc, cx as Number, cy as Number, minute as Double, dim as Boolean) as Void {
        var p = at(cx, cy, R_LINE, minute);
        if (dim) {
            dc.setColor(up > Sun.HORIZON ? 0xC89A60 : 0x5E5878, Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(p[0], p[1], 5);
            return;
        }
        if (up > -1.0d && sunBitmap != null) {
            dc.drawBitmap(p[0] - 64, p[1] - 64, sunBitmap);
            return;
        }
        dc.setColor(0x080A12, Graphics.COLOR_TRANSPARENT);
        dc.fillCircle(p[0], p[1], 11);
        dc.setColor(mix(0x3A3552, 0xC0703F, clamp((up + 40) / 36)), Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(2);
        dc.drawCircle(p[0], p[1], 9);
    }

    //! Where the moon stands in the glass, as on the web clock: the middle of the glass is straight
    //! up, the horizon is near the edge, east is on the left (the glass looks up at the sky), and
    //! all of it turns with the compass. The glass draws the sky out toward its edge, so the moon
    //! is put where that leaves it, and low down it is kept whole a little above where it stands.
    //! Returns x, y, the way to the sun in radians and how far from new to full it is (0 to 12), or
    //! null when it is under the horizon.
    function moonSpot(cx as Number, cy as Number, turn as Double) as Array? {
        if (moonSky[2] < -0.017) {
            return null;
        }
        var m = skyAt(moonSky, turn);
        var e = m[2] < 1 ? m[2] : 1.0d;
        var want = m[2] < 0.97 ? m[2] : 0.97d;
        for (var i = 0; i < 6; i++) {
            e -= (e * (0.8 + 0.2 * e * e * e) - want) / (0.8 + 0.8 * e * e * e);
        }
        e = e < 0.85 ? e : 0.85d;
        var r = e * R_WINDOW;
        var x = cx + r * Math.sin(m[3]);
        var y = cy - r * Math.cos(m[3]);
        // The lit side faces the sun, as both stand in the glass before it is drawn out.
        var s = skyAt(sunSky, turn);
        var way = Math.atan2(s[1] - m[1], s[0] - m[0]);
        var step = Math.round((Math.PI - moonSky[3]) / Math.PI * 12).toNumber();
        return [x.toFloat(), y.toFloat(), way, step < 0 ? 0 : step > 12 ? 12 : step];
    }

    //! A point in the sky in the glass: x and y (right and down, the glass's radius 1) before the
    //! glass draws it out, how far out that is, and its angle clockwise from the top in radians.
    function skyAt(o as Array<Double>, turn as Double) as Array<Double> {
        var up_ = o[2] > 1 ? 1.0d : o[2] < -1 ? -1.0d : o[2];
        var out = (1 - Math.asin(up_) / Sun.RAD / 90) * 0.9;
        var angle = (turn - Math.atan2(o[0], o[1]) / Sun.RAD) * Sun.RAD;
        return [(out * Math.sin(angle)).toDouble(), (-out * Math.cos(angle)).toDouble(), out.toDouble(), angle.toDouble()];
    }

    //! The moon in the glass: lit from the sun's side, bright with its seas at night and its dark
    //! part nearly the night sky; by day a pale shape in the blue. Behind cloud it is not seen. In
    //! always-on mode it is a thin outline of its lit part.
    function drawMoon(dc as Graphics.Dc, cx as Number, cy as Number, turn as Double, dim as Boolean) as Void {
        var spot = moonSpot(cx, cy, turn);
        if (spot == null) {
            return;
        }
        var way = spot[2];
        if (dim) {
            var r = 10;
            var k = -Math.cos(moonSky[3]);
            dc.setColor(0x6E6A82, Graphics.COLOR_TRANSPARENT);
            dc.setPenWidth(1);
            for (var edge = 0; edge < 2; edge++) {
                var px = 0.0;
                var py = 0.0;
                for (var i = 0; i <= 16; i++) {
                    var b = Math.PI * (i / 16.0 - 0.5);
                    var lx = (edge == 0 ? 1 : k) * r * Math.cos(b);
                    var ly = r * Math.sin(b);
                    var qx = spot[0] + lx * Math.cos(way) - ly * Math.sin(way);
                    var qy = spot[1] + lx * Math.sin(way) + ly * Math.cos(way);
                    if (i > 0) {
                        dc.drawLine(px, py, qx, qy);
                    }
                    px = qx;
                    py = qy;
                }
            }
            return;
        }
        if (sky == :cloudy || sky == :rain || sky == :snow || sky == :fog) {
            return;
        }
        var night = up < -4;
        var id = (night ? Moons.night() : Moons.day())[spot[3]];
        if (id != moonShown) {
            moonShown = id;
            moonBitmap = null;
            moonBitmap = WatchUi.loadResource(id);
        }
        if (moonBitmap == null) {
            return;
        }
        var half = Moons.SIDE / 2.0;
        if ((dc has :drawBitmap2) && (Graphics has :AffineTransform)) {
            var t = new Graphics.AffineTransform();
            t.translate(half, half);
            t.rotate(way.toFloat());
            t.translate(-half, -half);
            dc.drawBitmap2(spot[0] - half, spot[1] - half, moonBitmap, {:transform => t, :filterMode => Graphics.FILTER_MODE_BILINEAR});
        } else {
            dc.drawBitmap(spot[0] - half, spot[1] - half, moonBitmap);
        }
    }

    function drawTime(dc as Graphics.Dc, cx as Number, cy as Number, time as String, dim as Boolean) as Void {
        var justify = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        var y = cy - 6;
        var font = fonts[:time];
        if (dim) {
            // In outline: the figures drawn four times around, then cut out in black.
            dc.setColor(0x8890A0, Graphics.COLOR_TRANSPARENT);
            dc.drawText(cx - 2, y, font, time, justify);
            dc.drawText(cx + 2, y, font, time, justify);
            dc.drawText(cx, y - 2, font, time, justify);
            dc.drawText(cx, y + 2, font, time, justify);
            dc.setColor(Graphics.COLOR_BLACK, Graphics.COLOR_TRANSPARENT);
            dc.drawText(cx, y, font, time, justify);
            return;
        }
        // Raised off the glass as on the web clock: a wide, faint deep-blue shadow under white.
        var left = cx - dc.getTextWidthInPixels(time, font) / 2;
        var top = y - dc.getFontHeight(font) / 2;
        var chars = time.toCharArray();
        var ids = Shadow.ids();
        for (var i = 0; i < chars.size(); i++) {
            var code = chars[i] == ':' ? 10 : chars[i].toNumber() - 48;
            if (shadows[code] == null) {
                shadows[code] = WatchUi.loadResource(ids[code]);
            }
            var pen = left + (i == 0 ? 0 : dc.getTextWidthInPixels(time.substring(0, i), font));
            dc.drawBitmap(pen + Shadow.AT[code][0] + 1, top + Shadow.AT[code][1] + 3, shadows[code]);
        }
        dc.setColor(0xF6F4F0, Graphics.COLOR_TRANSPARENT);
        dc.drawText(left, top, font, time, Graphics.TEXT_JUSTIFY_LEFT);
    }

    //! The day and date over the time, quietly: "sat 19 dec".
    function drawDate(dc as Graphics.Dc, cx as Number, cy as Number, clock as Time.Gregorian.Info, dim as Boolean) as Void {
        var days = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
        var months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
        var text = days[(clock.day_of_week as Number) - 1] + " " + clock.day + " " + months[(clock.month as Number) - 1];
        if (!"".equals(warmth)) {
            text += "  \u00b7  " + warmth;
        }
        var y = cy - 66;
        var justify = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        if (!dim) {
            dc.setColor(shade(0.35), Graphics.COLOR_TRANSPARENT);
            dc.drawText(cx, y + 1, fonts[:lineShadow], text, justify);
        }
        dc.setColor(dim ? 0x5A6078 : 0xC4C8D8, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx, y, fonts[:line], text, justify);
    }

    function drawLine(dc as Graphics.Dc, cx as Number, cy as Number, text as String, dim as Boolean) as Void {
        var y = cy + 54;
        var justify = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        if (!dim) {
            dc.setColor(shade(0.35), Graphics.COLOR_TRANSPARENT);
            dc.drawText(cx, y + 1, fonts[:lineShadow], text, justify);
        }
        dc.setColor(dim ? 0x707890 : 0xEEEEF2, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx, y, fonts[:line], text, justify);
    }

    //! The web clock's shadow, rgb(0 10 40) at some strength over the glass. A watch font has one
    //! colour and no strength, so the colour is mixed with the glass it falls on.
    function shade(strength as Float) as Number {
        var glassColour = {
            :night => 0x0A0C18, :dusk => 0x3A3E7A, :duskAm => 0x3A3E7A, :golden => 0x4A4A86, :goldenAm => 0x4A4A86,
            :low => 0x3A5CA8, :high => 0x3C78C8, :cloudy => 0x4C5470,
        }[glassTone];
        return mix(glassColour == null ? 0x10142A : glassColour, 0x000A28, strength);
    }

    //! The weather the watch last had from the phone, as what the glass shows: clear, partly
    //! cloudy, cloudy, rain, snow or fog. Older than three hours, it is left out.
    function readWeather(moment as Time.Moment, settings as System.DeviceSettings) as Void {
        sky = :clear;
        warmth = "";
        var forced = forcedSky();
        if (forced != null) {
            sky = forced;
            warmth = "3\u00b0";
            return;
        }
        if (!(Toybox has :Weather)) {
            return;
        }
        var now = Weather.getCurrentConditions();
        if (now == null) {
            return;
        }
        var seen = now.observationTime;
        if (seen != null && moment.subtract(seen).value() > 3 * 3600) {
            return;
        }
        var c = now.condition;
        if (c != null) {
            sky = kindOf(c);
        }
        var t = now.temperature;
        if (t != null) {
            var f = settings.temperatureUnits == System.UNIT_STATUTE;
            var n = Math.round(f ? t * 9 / 5.0 + 32 : t.toFloat()).toNumber();
            warmth = n.toString() + "\u00b0";
        }
    }

    function kindOf(c as Number) as Symbol {
        var rain = [Weather.CONDITION_RAIN, Weather.CONDITION_LIGHT_RAIN, Weather.CONDITION_HEAVY_RAIN, Weather.CONDITION_SCATTERED_SHOWERS,
            Weather.CONDITION_LIGHT_SHOWERS, Weather.CONDITION_SHOWERS, Weather.CONDITION_HEAVY_SHOWERS, Weather.CONDITION_DRIZZLE,
            Weather.CONDITION_THUNDERSTORMS, Weather.CONDITION_SCATTERED_THUNDERSTORMS, Weather.CONDITION_FREEZING_RAIN,
            Weather.CONDITION_UNKNOWN_PRECIPITATION, Weather.CONDITION_SQUALL, Weather.CONDITION_HURRICANE,
            Weather.CONDITION_TROPICAL_STORM, Weather.CONDITION_TORNADO];
        var snow = [Weather.CONDITION_SNOW, Weather.CONDITION_LIGHT_SNOW, Weather.CONDITION_HEAVY_SNOW, Weather.CONDITION_LIGHT_RAIN_SNOW,
            Weather.CONDITION_HEAVY_RAIN_SNOW, Weather.CONDITION_RAIN_SNOW, Weather.CONDITION_WINTRY_MIX, Weather.CONDITION_FLURRIES,
            Weather.CONDITION_SLEET, Weather.CONDITION_ICE_SNOW, Weather.CONDITION_HAIL, Weather.CONDITION_ICE];
        var fog = [Weather.CONDITION_FOG, Weather.CONDITION_MIST, Weather.CONDITION_HAZY, Weather.CONDITION_HAZE, Weather.CONDITION_SMOKE,
            Weather.CONDITION_DUST, Weather.CONDITION_SAND, Weather.CONDITION_SANDSTORM, Weather.CONDITION_VOLCANIC_ASH];
        var cloudy = [Weather.CONDITION_CLOUDY, Weather.CONDITION_MOSTLY_CLOUDY, Weather.CONDITION_CLOUDY_CHANCE_OF_RAIN,
            Weather.CONDITION_CLOUDY_CHANCE_OF_SNOW, Weather.CONDITION_CLOUDY_CHANCE_OF_RAIN_SNOW];
        var partly = [Weather.CONDITION_PARTLY_CLOUDY, Weather.CONDITION_PARTLY_CLEAR, Weather.CONDITION_THIN_CLOUDS,
            Weather.CONDITION_CHANCE_OF_SHOWERS, Weather.CONDITION_CHANCE_OF_THUNDERSTORMS, Weather.CONDITION_CHANCE_OF_SNOW,
            Weather.CONDITION_CHANCE_OF_RAIN_SNOW];
        if (rain.indexOf(c) >= 0) {
            return :rain;
        }
        if (snow.indexOf(c) >= 0) {
            return :snow;
        }
        if (fog.indexOf(c) >= 0) {
            return :fog;
        }
        if (cloudy.indexOf(c) >= 0) {
            return :cloudy;
        }
        return partly.indexOf(c) >= 0 ? :partly : :clear;
    }

    //! Only in debug builds: a weather to show instead of the real one, for the simulator.
    (:debug)
    function forcedSky() as Symbol? {
        return Debug.SKY;
    }

    (:release)
    function forcedSky() as Symbol? {
        return null;
    }

    //! Only in debug builds: always-on mode without waiting for the simulator to sleep.
    (:debug)
    function forcedDim() as Boolean {
        return Debug.DIM;
    }

    (:release)
    function forcedDim() as Boolean {
        return false;
    }

    //! Only in debug builds: a compass heading in degrees to show, as the simulator has none.
    (:debug)
    function fakeHeading() as Numeric? {
        return Debug.HEADING;
    }

    (:release)
    function fakeHeading() as Numeric? {
        return null;
    }

    //! The last place the watch knew, kept for when it knows none.
    function locate() as Array<Double>? {
        var pin = pinned();
        if (pin != null) {
            return pin;
        }
        var info = Activity.getActivityInfo();
        var where = info != null ? info.currentLocation : null;
        if (where == null && (Toybox has :Position)) {
            // The last fix the watch had, from any activity or app.
            var fix = Position.getInfo();
            if (fix != null && fix.accuracy != Position.QUALITY_NOT_AVAILABLE) {
                where = fix.position;
            }
        }
        if (where == null && (Toybox has :Weather)) {
            var now = Weather.getCurrentConditions();
            where = now != null ? now.observationLocationPosition : null;
        }
        if (where != null) {
            var deg = where.toDegrees();
            var lat = deg[0].toDouble();
            var lon = deg[1].toDouble();
            // An unknown position reads as 180, 180.
            if (lat.abs() <= 90 && lon.abs() <= 180 && !(lat == 0 && lon == 0)) {
                // Kept only when it has moved a little, not on every redraw.
                if (stored == null || (stored[0] - lat).abs() > 0.01 || (stored[1] - lon).abs() > 0.01) {
                    stored = [lat, lon];
                    Application.Storage.setValue("place", stored);
                }
                return [lat, lon];
            }
        }
        var kept = Application.Storage.getValue("place");
        if (kept instanceof Array && kept.size() == 2) {
            return [(kept[0] as Numeric).toDouble(), (kept[1] as Numeric).toDouble()];
        }
        return fallback();
    }

    //! Only in debug builds: Stockholm, so the face can be seen in the simulator before a position is set.
    (:debug)
    function fallback() as Array<Double>? {
        return [59.3293d, 18.0686d];
    }

    (:release)
    function fallback() as Array<Double>? {
        return null;
    }

    //! Only in debug builds: Stockholm whatever the simulator says, so pictures can be compared.
    (:debug)
    function pinned() as Array<Double>? {
        return Debug.STOCKHOLM ? [59.3293d, 18.0686d] : null;
    }

    (:release)
    function pinned() as Array<Double>? {
        return null;
    }

    //! Only in debug builds: seconds to move the clock on by, to hold it at Debug.AT minutes
    //! past midnight and look at other times of day.
    (:debug)
    function offset() as Number {
        if (Debug.AT < 0) {
            return Debug.DAYS * 86400;
        }
        var c = Time.Gregorian.info(Time.now(), Time.FORMAT_SHORT);
        return Debug.DAYS * 86400 + Debug.AT * 60 - (c.hour * 3600 + c.min * 60 + c.sec);
    }

    (:release)
    function offset() as Number {
        return 0;
    }

    //! A point on the dial. The minute m sits at m / 1440 * 360 + 180 degrees clockwise from the top.
    function at(cx as Number, cy as Number, r as Numeric, minute as Numeric) as Array<Float> {
        var a = (minute / 4.0d + 180) * Sun.RAD;
        return [(cx + r * Math.sin(a)).toFloat(), (cy - r * Math.cos(a)).toFloat()];
    }

    //! How far apart two angles are, in degrees, 0 to 180.
    function gap(a as Numeric, b as Numeric) as Double {
        var d = Sun.wrap((a - b).toDouble(), 360.0d);
        return d > 180 ? 360 - d : d;
    }

    function clamp(x as Numeric) as Double {
        return (x < 0 ? 0 : x > 1 ? 1 : x).toDouble();
    }

    function clockText(minute as Numeric) as String {
        var m = Math.round(minute).toNumber() % 1440;
        return (m / 60).format("%02d") + ":" + (m % 60).format("%02d");
    }

    //! Always on a 24-hour clock, as the dial is.
    function timeText(clock as Time.Gregorian.Info) as String {
        return (clock.hour as Number).format("%02d") + ":" + (clock.min as Number).format("%02d");
    }

    function mix(a as Number, b as Number, t as Numeric) as Number {
        var out = 0;
        for (var shift = 0; shift <= 16; shift += 8) {
            var x = (a >> shift) & 0xFF;
            var y = (b >> shift) & 0xFF;
            out |= (x + (y - x) * t).toNumber() << shift;
        }
        return out;
    }
}
