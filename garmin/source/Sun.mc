// Where the sun is, for any place and day: the solar maths of src/sun.ts, done on the watch so the
// face needs neither the phone nor the weather feed. Times are seconds since 1970, as Doubles.

import Toybox.Lang;
import Toybox.Math;

module Sun {
    const RAD = 0.017453292519943295d;
    const TURN = 6.283185307179586d;
    const DAY = 86400.0d;

    //! The sun's upper edge is on the horizon here, with the bend of the air counted in.
    const HORIZON = -0.833d;
    //! The end of civil twilight.
    const DUSK = -6.0d;

    function floorOf(x as Double) as Double {
        var k = x.toLong().toDouble();
        return k > x ? k - 1.0d : k;
    }

    //! x wrapped into [0, m).
    function wrap(x as Double, m as Double) as Double {
        return x - floorOf(x / m) * m;
    }

    //! An angle in radians wrapped into [-pi, pi).
    function half(x as Double) as Double {
        return wrap(x + Math.PI, TURN) - Math.PI;
    }

    //! The low-precision formula from the Astronomical Almanac, as in sunPosition() in src/sun.ts:
    //! [declination, hour angle], both in radians.
    function position(secs as Double, lon as Double) as Array<Double> {
        var n = secs / DAY - 10957.5d; // days since J2000
        var g = wrap(357.528d + 0.9856003d * n, 360.0d) * RAD;
        var ecliptic = (wrap(280.46d + 0.9856474d * n, 360.0d) + 1.915d * Math.sin(g) + 0.02d * Math.sin(2 * g)) * RAD;
        var tilt = 23.439d * RAD;
        var declination = Math.asin(Math.sin(tilt) * Math.sin(ecliptic)).toDouble();
        var ascension = Math.atan2(Math.cos(tilt) * Math.sin(ecliptic), Math.cos(ecliptic)).toDouble();
        var sidereal = wrap(18.697374558d + 24.06570982441908d * n, 24.0d) * 15.0d + lon;
        return [declination, sidereal * RAD - ascension];
    }

    //! The sun's height over the horizon, in degrees.
    function altitude(secs as Double, lat as Double, lon as Double) as Double {
        var p = position(secs, lon);
        var phi = lat * RAD;
        var s = Math.sin(phi) * Math.sin(p[0]) + Math.cos(phi) * Math.cos(p[0]) * Math.cos(p[1]);
        return (Math.asin(s > 1 ? 1 : s) / RAD).toDouble();
    }

    //! The minute after `start` the sun passes `height` going up or down, or null when it does not
    //! that day. A crossing past midnight counts on the day it happens, as in sunDay() in src/sun.ts,
    //! so the solar days on either side are looked at too: a summer sunset can fall at 00:20.
    function crossing(start as Double, lat as Double, lon as Double, height as Double, rising as Boolean) as Double? {
        var found = null;
        for (var near = -1; near <= 1; near++) {
            var t = crossingNear(start + DAY / 2 + near * DAY, lat, lon, height, rising);
            if (t != null && t >= start && t < start + DAY) {
                found = (t - start) / 60.0d;
            }
        }
        return found;
    }

    //! The moment the sun passes `height` nearest the solar noon closest to `t`, from the hour angle,
    //! refined a few times as the sun moves on. Null when it stays on one side of it.
    function crossingNear(t as Double, lat as Double, lon as Double, height as Double, rising as Boolean) as Double? {
        var phi = lat * RAD;
        var h = Math.sin(height * RAD);
        for (var i = 0; i < 5; i++) {
            var p = position(t, lon);
            var c = (h - Math.sin(phi) * Math.sin(p[0])) / (Math.cos(phi) * Math.cos(p[0]));
            // On a day the sun only grazes the height, the first guess can miss it: look again at
            // solar midnight or noon, where it comes closest, and give up only if it misses there too.
            if (c < -1 || c > 1) {
                if (i == 4) {
                    return null;
                }
                c = c < -1 ? -1 : 1;
            }
            var target = Math.acos(c).toDouble();
            if (rising) {
                target = -target;
            }
            t += half(target - p[1]) / TURN * DAY;
        }
        return t;
    }

    //! Whether the sun is up at all that day, and whether it is up all of it, from where it stands at noon.
    function polar(start as Double, lat as Double, lon as Double, height as Double) as Array<Boolean> {
        var d = position(start + DAY / 2, lon)[0] / RAD;
        var highest = 90 - (lat - d).abs();
        var lowest = (lat + d).abs() - 90;
        return [highest > height, lowest > height];
    }

    //! [sunrise, sunset, minutes of daylight] for the day that starts at `start`: minutes after
    //! midnight, null when the sun does not cross the horizon that way that day.
    function day(start as Double, lat as Double, lon as Double, height as Double) as Array {
        var rise = crossing(start, lat, lon, height, true);
        var set = crossing(start, lat, lon, height, false);
        var light;
        if (rise != null && set != null) {
            light = set > rise ? set - rise : 1440 - rise + set;
        } else if (rise != null) {
            light = 1440 - rise;
        } else if (set != null) {
            light = set;
        } else {
            light = polar(start, lat, lon, height)[1] ? 1440.0d : 0.0d;
        }
        return [rise, set, light];
    }

    //! 392 as "6 h 32 min".
    function duration(minutes as Numeric) as String {
        var m = Math.round(minutes).toNumber();
        if (m < 60) {
            return m + " min";
        }
        return m % 60 != 0 ? (m / 60) + " h " + (m % 60) + " min" : (m / 60) + " h";
    }

    //! What comes next for the sun, said as how long there is to it: "sunset in 1 h 33 min". Where the
    //! sun does not rise or set that day, it is how many days that lasts. sunAhead() in src/clock.ts.
    function ahead(start as Double, minute as Double, lat as Double, lon as Double) as String {
        var sun = day(start, lat, lon, HORIZON);
        var name = null;
        var at = 0.0d;
        if (sun[0] != null && sun[0] > minute) {
            name = "sunrise";
            at = sun[0];
        }
        if (sun[1] != null && sun[1] > minute && (name == null || sun[1] < at)) {
            name = "sunset";
            at = sun[1];
        }
        if (name != null) {
            return name + " in " + duration(at - minute > 1 ? at - minute : 1);
        }
        var dark = sun[2] == 0;
        var bright = sun[2] >= 1439;
        if (!dark && !bright) {
            // An ordinary evening: the next thing is the morning.
            var then = day(start + DAY, lat, lon, HORIZON);
            if (then[0] != null) {
                return "sunrise in " + duration(1440 - minute + then[0]);
            }
            if (then[1] != null) {
                return "sunset in " + duration(1440 - minute + then[1]);
            }
            return then[2] == 0 ? "no sun tomorrow" : "sun all night";
        }
        return polarAhead(start, lat, lon, dark);
    }

    //! How long a polar night or a midnight sun lasts. Does not depend on the minute, so the face keeps it for the day.
    var polarKey as String = "";
    var polarText as String = "";

    function polarAhead(start as Double, lat as Double, lon as Double, dark as Boolean) as String {
        var key = start + "," + lat + "," + lon + "," + dark;
        if (key.equals(polarKey)) {
            return polarText;
        }
        polarKey = key;
        polarText = countPolar(start, lat, lon, dark);
        return polarText;
    }

    function countPolar(start as Double, lat as Double, lon as Double, dark as Boolean) as String {
        for (var more = 1; more <= 200; more++) {
            var then = polar(start + more * DAY, lat, lon, HORIZON);
            if (dark ? then[0] : !then[1]) {
                if (more == 1) {
                    return dark ? "sun back tomorrow" : "sun sets tomorrow";
                }
                return dark ? "no sun for " + more + " days" : "sun up for " + more + " more days";
            }
        }
        return dark ? "no sun today" : "sun all night";
    }

    //! A point in the sky as seen from a place, from its declination and hour angle (radians):
    //! how far east, north and up it is, each -1 to 1, as overhead() in src/stars.ts.
    function overhead(dec as Double, hour as Double, lat as Double) as Array<Double> {
        var phi = lat * RAD;
        return [
            (-Math.cos(dec) * Math.sin(hour)).toDouble(),
            (Math.cos(phi) * Math.sin(dec) - Math.sin(phi) * Math.cos(dec) * Math.cos(hour)).toDouble(),
            (Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(hour)).toDouble(),
        ];
    }

    //! Where the sun is over a place: east, north and up, as overhead().
    function sunSky(secs as Double, lat as Double, lon as Double) as Array<Double> {
        var p = position(secs, lon);
        return overhead(p[0], p[1], lat);
    }

    //! Where the moon is over a place, and how it is lit: east, north, up, and the angle at the moon
    //! between the sun and us in radians (0 full, pi new). The main terms of Meeus, as moonAt() in
    //! src/luna.ts.
    function moonSky(secs as Double, lat as Double, lon as Double) as Array<Double> {
        var days = secs / DAY - 10957.5d;
        var t = days / 36525.0d;
        var mean = 218.3164477d + 481267.88123421d * t;
        var d = wrap(297.8501921d + 445267.1114034d * t, 360.0d) * RAD;
        var m = wrap(357.5291092d + 35999.0502909d * t, 360.0d) * RAD;
        var n = wrap(134.9633964d + 477198.8675055d * t, 360.0d) * RAD;
        var f = wrap(93.272095d + 483202.0175233d * t, 360.0d) * RAD;
        var tilt = (23.4392911d - 0.0130042d * t) * RAD;
        var lon_ = (wrap(mean, 360.0d) + 6.288774d * Math.sin(n) + 1.274027d * Math.sin(2 * d - n) + 0.658314d * Math.sin(2 * d)
            + 0.213618d * Math.sin(2 * n) - 0.185116d * Math.sin(m) - 0.114332d * Math.sin(2 * f) + 0.058793d * Math.sin(2 * d - 2 * n)
            + 0.057066d * Math.sin(2 * d - m - n) + 0.053322d * Math.sin(2 * d + n) + 0.045758d * Math.sin(2 * d - m)
            - 0.040923d * Math.sin(m - n) - 0.03472d * Math.sin(d) - 0.030383d * Math.sin(m + n)) * RAD;
        var lat_ = (5.128122d * Math.sin(f) + 0.280602d * Math.sin(n + f) + 0.277693d * Math.sin(n - f) + 0.173237d * Math.sin(2 * d - f)
            + 0.055413d * Math.sin(2 * d - n + f) + 0.046271d * Math.sin(2 * d - n - f) + 0.032573d * Math.sin(2 * d + f)) * RAD;
        var distance = 385000.56d - 20905.355d * Math.cos(n) - 3699.111d * Math.cos(2 * d - n) - 2955.968d * Math.cos(2 * d) - 569.925d * Math.cos(2 * n);
        var sun = (wrap(280.46646d + 36000.76983d * t, 360.0d) + 1.914602d * Math.sin(m) + 0.019993d * Math.sin(2 * m)) * RAD;
        var apart = Math.acos(Math.cos(lat_) * Math.cos(lon_ - sun));
        var phase = Math.atan2(149597870.0d * Math.sin(apart), distance - 149597870.0d * Math.cos(apart)).toDouble();
        var ra = Math.atan2(Math.sin(lon_) * Math.cos(tilt) - Math.tan(lat_) * Math.sin(tilt), Math.cos(lon_)).toDouble();
        var dec = Math.asin(Math.sin(lat_) * Math.cos(tilt) + Math.cos(lat_) * Math.sin(tilt) * Math.sin(lon_)).toDouble();
        var turned = wrap(280.46061837d + 360.98564736629d * days + lon, 360.0d) * RAD;
        var o = overhead(dec, turned - ra, lat);
        return [o[0], o[1], o[2], phase];
    }
}
