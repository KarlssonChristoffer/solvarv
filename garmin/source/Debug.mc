// Only for looking at the face in the simulator: a time of day to hold, a weather to show, and
// Stockholm as the place. Release builds leave all of it out.
import Toybox.Lang;

(:debug)
module Debug {
    const AT = -1; // minutes past midnight, or -1 for the real time
    const SKY = null; // :clear, :partly, :cloudy, :rain, :snow or :fog, or null for the real weather
    const STOCKHOLM = true;
    const DIM = false; // true to show always-on mode, as asleep
    const MOON = null; // the moon's age, 0 new to 0.5 full to 1, or null for the real one
    const HEADING = null; // degrees the watch faces, or null for its own compass
}
