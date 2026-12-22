// Made by tools/make_assets.py: the moon's pictures, lit from the right, from new (0) to full (12).
// Their size goes with the screen's: the view reads it off the picture.
import Toybox.Lang;

module Moons {
    function night() as Array {
        return [Rez.Drawables.MoonNight00, Rez.Drawables.MoonNight01, Rez.Drawables.MoonNight02, Rez.Drawables.MoonNight03, Rez.Drawables.MoonNight04, Rez.Drawables.MoonNight05, Rez.Drawables.MoonNight06, Rez.Drawables.MoonNight07, Rez.Drawables.MoonNight08, Rez.Drawables.MoonNight09, Rez.Drawables.MoonNight10, Rez.Drawables.MoonNight11, Rez.Drawables.MoonNight12];
    }

    function day() as Array {
        return [Rez.Drawables.MoonDay00, Rez.Drawables.MoonDay01, Rez.Drawables.MoonDay02, Rez.Drawables.MoonDay03, Rez.Drawables.MoonDay04, Rez.Drawables.MoonDay05, Rez.Drawables.MoonDay06, Rez.Drawables.MoonDay07, Rez.Drawables.MoonDay08, Rez.Drawables.MoonDay09, Rez.Drawables.MoonDay10, Rez.Drawables.MoonDay11, Rez.Drawables.MoonDay12];
    }
}
