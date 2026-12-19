// Made by tools/make_assets.py: where each figure's shadow sits against the pen, for 0-9 and ':'.
import Toybox.Lang;

module Shadow {
    const AT = [
        [-33, 1],
        [-33, 2],
        [-33, 1],
        [-33, 2],
        [-33, 2],
        [-33, 2],
        [-33, 2],
        [-33, 3],
        [-33, 2],
        [-33, 1],
        [-33, 20],
    ];

    function ids() as Array {
        return [Rez.Drawables.Shadow0, Rez.Drawables.Shadow1, Rez.Drawables.Shadow2, Rez.Drawables.Shadow3, Rez.Drawables.Shadow4, Rez.Drawables.Shadow5, Rez.Drawables.Shadow6, Rez.Drawables.Shadow7, Rez.Drawables.Shadow8, Rez.Drawables.Shadow9, Rez.Drawables.ShadowColon];
    }
}
