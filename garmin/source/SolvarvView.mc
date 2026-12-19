// The solvarv clock as a watch face, drawn after the web clock. A 24-hour dial: noon at the top,
// midnight at the bottom, the day running clockwise. A thin line in the dark rim band is today's
// light, orange at the horizon and gold toward noon, violet at night. The sun blooms on it at the
// hour, and the glass in the middle is the sky overhead, taken from the web clock's own shader.

import Toybox.Activity;
import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.System;
import Toybox.Time;
import Toybox.Time.Gregorian;
import Toybox.WatchUi;
import Toybox.Weather;

class SolvarvView extends WatchUi.WatchFace {
    // The web clock's colours, read off its picture.
    const BACK = 0x07080F;
    const BAND = 0x121013;
    const BAND_LIT = 0x645244;
    const BRONZE_DARK = 0x221C1B;
    const BRONZE_LIT = 0xC4A07A;
    const NIGHT = 0x4A4160;
    const HORIZON_GLOW = 0xFF8959;
    const NOON_GLOW = 0xFFD59B;
    const HIGH_GLOW = 0xFFECCB;
    const MARKS = 0x8C8C96;

    // Where things are on a 454 px face, scaled from the web clock (its outer bronze ring at 223).
    const R_LINE = 199;
    const R_GLASS = 164;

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
    // The sun's height through the day, every 10 minutes, worked out once a day.
    var dayKey as String = "";
    var heights as Array<Double> = [];
    // The rim and the glass, drawn once a minute and kept.
    var face = null;
    var faceKey as String = "";
    var glassId as Symbol? = null;
    var glass = null;
    var sunBitmap = null;
    var fonts as Dictionary = {};

    function initialize() {
        WatchFace.initialize();
    }

    function onLayout(dc as Graphics.Dc) as Void {
        fonts = {
            :time => WatchUi.loadResource(Rez.Fonts.Time),
            :timeShadow => WatchUi.loadResource(Rez.Fonts.TimeShadow),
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
        var dim = asleep && (settings has :requiresBurnInProtection) && settings.requiresBurnInProtection;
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
        var place = locate();

        if (dc has :setAntiAlias) {
            dc.setAntiAlias(true);
        }
        dc.setColor(dim ? Graphics.COLOR_BLACK : BACK, dim ? Graphics.COLOR_BLACK : BACK);
        dc.clear();

        if (place == null) {
            drawTime(dc, cx, cy, time, dim);
            drawLine(dc, cx, cy, "waiting for a position", dim);
            return;
        }
        var lat = place[0];
        var lon = place[1];
        var now = start + "," + clock.hour + ":" + clock.min + "," + lat + "," + lon;
        if (!now.equals(key)) {
            key = now;
            sun = Sun.day(start, lat, lon, Sun.HORIZON);
            next = Sun.ahead(start, minute, lat, lon);
            up = Sun.altitude(secs, lat, lon);
            morning = Sun.half(Sun.position(secs, lon)[1]) < 0;
            sunAngle = minute / 4.0d + 180;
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
        drawSun(dc, cx, cy, minute, false);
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

        // The dark band the light runs in, warmed where the sun stands.
        var light = clamp((up + 4) / 10);
        dc.setPenWidth(42);
        for (var a = 0; a < 360; a += 5) {
            var near = Math.pow(Math.cos(gap(a + 2.5, sunAngle) * Sun.RAD / 2), 16);
            dc.setColor(mix(BAND, BAND_LIT, light * near), Graphics.COLOR_TRANSPARENT);
            dc.drawArc(cx, cy, R_LINE, Graphics.ARC_CLOCKWISE, 90 - a, 90 - a - 5.5);
        }
        // The bronze rings, lit toward the sun.
        dc.setPenWidth(4);
        for (var a = 0; a < 360; a += 5) {
            var near = Math.pow(Math.cos(gap(a + 2.5, sunAngle) * Sun.RAD / 2), 6);
            dc.setColor(mix(BRONZE_DARK, BRONZE_LIT, 0.12 + 0.88 * light * near), Graphics.COLOR_TRANSPARENT);
            dc.drawArc(cx, cy, 221, Graphics.ARC_CLOCKWISE, 90 - a, 90 - a - 5.5);
            dc.drawArc(cx, cy, 177, Graphics.ARC_CLOCKWISE, 90 - a, 90 - a - 5.5);
        }
        drawLight(dc, cx, cy, false);
        drawMarks(dc, cx, cy);

        // The glass: the sky overhead, as the web clock shows it at about this height of the sun.
        var id = up < -9 ? :night : up < -3 ? (morning ? :duskAm : :dusk) : up < 3 ? (morning ? :goldenAm : :golden) : up < 12 ? :low : :high;
        if (id != glassId) {
            glassId = id;
            var rez = {
                :night => Rez.Drawables.GlassNight, :dusk => Rez.Drawables.GlassDusk, :duskAm => Rez.Drawables.GlassDuskAm,
                :golden => Rez.Drawables.GlassGolden, :goldenAm => Rez.Drawables.GlassGoldenAm, :low => Rez.Drawables.GlassLow, :high => Rez.Drawables.GlassHigh,
            };
            glass = null;
            glass = WatchUi.loadResource(rez[id]);
        }
        // The lip around it, then the sky.
        dc.setColor(0x1A1C28, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(12);
        dc.drawCircle(cx, cy, 170);
        dc.setColor(0x4A5068, Graphics.COLOR_TRANSPARENT);
        dc.setPenWidth(2);
        dc.drawCircle(cx, cy, 166);
        if (glass != null) {
            dc.drawBitmap(cx - R_GLASS, cy - R_GLASS, glass);
        }
        // East is on the left: the glass looks up at the sky.
        var letters = ["N", "W", "S", "E"];
        dc.setColor(0xB4B9CC, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; i < 4; i++) {
            var x = cx + 150 * Math.sin(i * 90 * Sun.RAD);
            var y = cy - 150 * Math.cos(i * 90 * Sun.RAD);
            dc.drawText(x, y, fonts[:compass], letters[i], Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER);
        }
    }

    //! The day's light as a line on the rim, every ten minutes coloured by how high the sun is then.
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
                        pen = 12;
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
        for (var h = 0; h < 24; h++) {
            var major = h % 6 == 0;
            dc.setColor(major ? 0x61626A : 0x37383E, Graphics.COLOR_TRANSPARENT);
            dc.setPenWidth(major ? 2 : 1);
            var a = at(cx, cy, 224, h * 60);
            var b = at(cx, cy, 227, h * 60);
            dc.drawLine(a[0], a[1], b[0], b[1]);
        }
        if (!(dc has :drawRadialText) || !(Graphics has :getVectorFont)) {
            return;
        }
        var font = Graphics.getVectorFont({:face => ["RobotoRegular", "Roboto"], :size => 15});
        if (font == null) {
            return;
        }
        var labels = [];
        if (sun[0] != null) {
            labels.add([sun[0], "sunrise " + clockText(sun[0])]);
        }
        if (sun[1] != null) {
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
            dc.drawRadialText(cx, cy, font, labels[i][1], Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER, angle, 186,
                top ? Graphics.RADIAL_TEXT_DIRECTION_CLOCKWISE : Graphics.RADIAL_TEXT_DIRECTION_COUNTER_CLOCKWISE);
        }
    }

    function drawSun(dc as Graphics.Dc, cx as Number, cy as Number, minute as Double, dim as Boolean) as Void {
        var p = at(cx, cy, R_LINE, minute);
        if (dim) {
            dc.setColor(up > Sun.HORIZON ? 0xC89A60 : 0x5E5878, Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(p[0], p[1], 5);
            return;
        }
        if (up > Sun.HORIZON && sunBitmap != null) {
            dc.drawBitmap(p[0] - 64, p[1] - 64, sunBitmap);
        } else {
            // Under the horizon the hour is a hollow ring, as on the web clock.
            dc.setColor(BAND, Graphics.COLOR_TRANSPARENT);
            dc.fillCircle(p[0], p[1], 11);
            dc.setColor(0x8E86A8, Graphics.COLOR_TRANSPARENT);
            dc.setPenWidth(2);
            dc.drawCircle(p[0], p[1], 9);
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
        // Raised off the glass as on the web clock: a soft deep-blue shadow, a grey lower edge, white.
        dc.setColor(shade(0.55), Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx, y + 4, fonts[:timeShadow], time, justify);
        dc.setColor(0xB8BDCB, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx, y + 2, font, time, justify);
        dc.setColor(0xF6F4F0, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx, y, font, time, justify);
    }

    function drawLine(dc as Graphics.Dc, cx as Number, cy as Number, text as String, dim as Boolean) as Void {
        var y = cy + 54;
        var justify = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;
        if (!dim) {
            dc.setColor(shade(0.6), Graphics.COLOR_TRANSPARENT);
            dc.drawText(cx, y + 2, fonts[:lineShadow], text, justify);
        }
        dc.setColor(dim ? 0x707890 : 0xEEEEF2, Graphics.COLOR_TRANSPARENT);
        dc.drawText(cx, y, fonts[:line], text, justify);
    }

    //! The web clock's shadow, rgb(0 10 40) at some strength over the glass. A watch font has one
    //! colour and no strength, so the colour is mixed with the glass it falls on.
    function shade(strength as Float) as Number {
        var glassColour = {
            :night => 0x0A0C18, :dusk => 0x3A3E7A, :duskAm => 0x3A3E7A, :golden => 0x4A4A86, :goldenAm => 0x4A4A86,
            :low => 0x3A5CA8, :high => 0x3C78C8,
        }[glassId];
        return mix(glassColour == null ? 0x10142A : glassColour, 0x000A28, strength);
    }

    //! The last place the watch knew, kept for when it knows none.
    function locate() as Array<Double>? {
        var info = Activity.getActivityInfo();
        var where = info != null ? info.currentLocation : null;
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
                Application.Storage.setValue("place", [lat, lon]);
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

    //! Only in debug builds: seconds to move the clock on by, to look at other times of day.
    (:debug)
    function offset() as Number {
        return 0;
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
