# Zone shape. Checks structure only, never buildability: a design that can't be
# built must still save. Kept in step with frontend engine/schema.js validateZone
# through the shared cases in frontend/src/engine/fixtures/zone.json.

ZONE_DIMENSIONS = ("width", "height", "depth")
ZONE_SOURCES = ("estimated", "entered", "measured")
ZONE_KEYS = (*ZONE_DIMENSIONS, "opening", "baseboard", "wall", "obstacles", "studs")
DIMENSION_KEYS = ("value", "source")

# The tape readings each size is worked out from. The size is the smallest of them.
READINGS = {
    "width": ("top", "middle", "bottom"),
    "height": ("left", "right"),
    "depth": ("left", "right"),
}
# The door opening: its clear width and height, and the return wall on each side.
OPENING_KEYS = ("width", "height", "left", "right")
BASEBOARD_KEYS = ("height", "thickness")
WALL_TYPES = ("drywall", "plaster", "masonry", "unknown")
OBSTACLE_KINDS = ("outlet", "switch", "vent", "pipe", "access", "light", "window", "soffit", "other")
# The wall an obstacle was measured from on each axis. The first is the default.
# "both" means it runs wall to wall on that axis.
OBSTACLE_SIDES = {
    "x": ("left", "right", "both"),
    "y": ("floor", "ceiling", "both"),
    "z": ("back", "front", "both"),
}

# The opening fields where 0 is a real reading: a return wall of 0 is flush with the
# side wall. Every baseboard field allows 0, which means there is no baseboard.
OPENING_ZERO_KEYS = ("left", "right")
WALL_KEYS = ("type",)
OBSTACLE_KEYS = ("id", "kind", "source", "x0", "x1", "y0", "y1", "z0", "z1", "from")
# The walls that take stud marks. Only the back wall for now: that is where the wall
# fixings go.
STUD_WALLS = ("back",)
STUD_KEYS = ("id", "x", "source")
# How a stud's position is known: guessed from the usual spacing, or found by the user.
STUD_SOURCES = ("estimated", "measured")

# The largest whole number JS holds exactly (Number.MAX_SAFE_INTEGER).
MAX_WHOLE = 2**53 - 1


def _is_whole(value, allow_zero=False):
    """Every length, reading and coordinate is checked here: a whole number no larger
    than 2^53 - 1, so it is the same number in JS and Python. Zero passes only where
    the caller says it is a real reading."""
    # bool is a subclass of int in Python; JSON true must not pass as 1.
    if isinstance(value, bool):
        return False
    # A float like 2304.0 passes: in JS it is indistinguishable from 2304.
    if isinstance(value, float):
        if not value.is_integer():
            return False
    elif not isinstance(value, int):
        return False
    return (0 if allow_zero else 1) <= value <= MAX_WHOLE


def validate_zone(zone):
    """Return a list of (path, message). An empty list means the zone is valid.

    Paths are dotted, e.g. "width.value"; "" means the zone itself.
    """
    if not isinstance(zone, dict):
        return [("", "Must be an object.")]

    errors = [(key, "Unknown field.") for key in zone if key not in ZONE_KEYS]

    for dim in ZONE_DIMENSIONS:
        if dim in zone:
            errors.extend(_validate_dimension(dim, zone[dim], reading_keys=READINGS[dim]))
    if "opening" in zone:
        errors.extend(_validate_group("opening", zone["opening"], OPENING_KEYS, OPENING_ZERO_KEYS))
    if "baseboard" in zone:
        errors.extend(_validate_group("baseboard", zone["baseboard"], BASEBOARD_KEYS, BASEBOARD_KEYS))
    if "wall" in zone:
        errors.extend(_validate_wall(zone["wall"]))
    if "obstacles" in zone:
        errors.extend(_validate_obstacles(zone["obstacles"]))

    if "studs" in zone:
        errors.extend(_validate_studs(zone["studs"]))
    return errors


def _validate_dimension(path, d, reading_keys=None, allow_zero=False):
    """{value, source}: value is a positive integer in 1/32" or None when not entered
    yet, and source is None exactly when value is None. reading_keys names the tape
    readings a size may carry; a field without them takes no readings key. allow_zero
    is for the fields where 0 is a real reading."""
    if not isinstance(d, dict):
        return [(path, "Must be an object with value and source.")]

    keys = (*DIMENSION_KEYS, "readings") if reading_keys else DIMENSION_KEYS
    errors = [(f"{path}.{key}", "Unknown field.") for key in d if key not in keys]

    has_value = "value" in d
    value = d.get("value")
    if not has_value:
        errors.append((f"{path}.value", "Required."))
    elif value is not None and not _is_whole(value, allow_zero):
        message = (
            "Must be a whole number of 1/32 inch, zero or more, or null."
            if allow_zero
            else "Must be a positive whole number of 1/32 inch, or null."
        )
        errors.append((f"{path}.value", message))

    if "source" not in d:
        errors.append((f"{path}.source", "Required."))
    elif has_value and value is None:
        if d["source"] is not None:
            errors.append((f"{path}.source", "Must be null when value is null."))
    elif d["source"] not in ZONE_SOURCES:
        errors.append((f"{path}.source", f"Must be one of {', '.join(ZONE_SOURCES)}."))

    if reading_keys and "readings" in d:
        errors.extend(_validate_readings(path, d["readings"], reading_keys))

    # Nothing estimated reaches a cut list, so a size may only be called measured when
    # every reading is in and it is the smallest of them. This runs only on a dimension
    # with no other error, so each reading is already a whole number or None.
    if reading_keys and not errors and d["source"] == "measured":
        readings = [d.get("readings", {}).get(key) for key in reading_keys]
        if any(reading is None for reading in readings):
            errors.append((f"{path}.source", "Must not be measured until every reading is in."))
        elif value != min(readings):
            errors.append((f"{path}.value", "Must be the smallest reading."))
    return errors


def _validate_readings(path, readings, keys):
    """The tape readings behind a size. Each is a positive integer in 1/32" or None,
    and a missing key means the same as None."""
    if not isinstance(readings, dict):
        return [(f"{path}.readings", "Must be an object.")]

    errors = []
    for key, reading in readings.items():
        if key not in keys:
            errors.append((f"{path}.readings.{key}", "Unknown field."))
        elif reading is not None and not _is_whole(reading):
            errors.append((f"{path}.readings.{key}", "Must be a positive whole number of 1/32 inch, or null."))
    return errors


def _validate_group(name, group, keys, zero_keys):
    """The opening or the baseboard: a set of single-reading fields, each optional and
    each a {value, source} with no readings."""
    if not isinstance(group, dict):
        return [(name, "Must be an object.")]

    errors = []
    for key, field in group.items():
        if key not in keys:
            errors.append((f"{name}.{key}", "Unknown field."))
        else:
            errors.extend(_validate_dimension(f"{name}.{key}", field, allow_zero=key in zero_keys))
    return errors


def _validate_wall(wall):
    """{type}: what the walls are made of. A missing type means not answered yet."""
    if not isinstance(wall, dict):
        return [("wall", "Must be an object.")]

    errors = []
    for key, value in wall.items():
        if key not in WALL_KEYS:
            errors.append((f"wall.{key}", "Unknown field."))
        elif value not in WALL_TYPES:
            errors.append(("wall.type", f"Must be one of {', '.join(WALL_TYPES)}."))
    return errors


def _validate_obstacles(obstacles):
    if not isinstance(obstacles, list):
        return [("obstacles", "Must be a list.")]

    errors = []
    ids = set()
    for i, obstacle in enumerate(obstacles):
        errors.extend(_validate_obstacle(f"obstacles.{i}", obstacle, ids))
    return errors


def _validate_obstacle(path, o, ids):
    """{id, kind, source, x0, x1, y0, y1, z0, z1, from?}: something in the space to
    keep clear of. Each pair is a distance range from the wall named in from on that
    axis. ids holds the ids of the obstacles before this one, and this one's is added."""
    if not isinstance(o, dict):
        return [(path, "Must be an object.")]

    errors = [(f"{path}.{key}", "Unknown field.") for key in o if key not in OBSTACLE_KEYS]

    # Only an id that is a real string is compared with the others.
    obstacle_id = o.get("id")
    if not isinstance(obstacle_id, str) or obstacle_id == "":
        errors.append((f"{path}.id", "Must be a non-empty string."))
    elif obstacle_id in ids:
        errors.append((f"{path}.id", "Must not repeat the id of another obstacle."))
    else:
        ids.add(obstacle_id)

    if o.get("kind") not in OBSTACLE_KINDS:
        errors.append((f"{path}.kind", f"Must be one of {', '.join(OBSTACLE_KINDS)}."))
    if o.get("source") not in ZONE_SOURCES:
        errors.append((f"{path}.source", f"Must be one of {', '.join(ZONE_SOURCES)}."))

    for axis in OBSTACLE_SIDES:
        near, far = f"{axis}0", f"{axis}1"
        for key in (near, far):
            if not _is_whole(o.get(key), allow_zero=True):
                errors.append((f"{path}.{key}", "Must be a whole number of 1/32 inch, zero or more."))
        # The two are compared only when both are whole numbers.
        if _is_whole(o.get(near), allow_zero=True) and _is_whole(o.get(far), allow_zero=True) and o[far] <= o[near]:
            errors.append((f"{path}.{far}", f"Must be more than {near}."))

    if "from" in o:
        errors.extend(_validate_from(f"{path}.from", o["from"]))
    return errors


def _validate_from(path, sides):
    """{x?, y?, z?}: the wall an obstacle's numbers were measured from on each axis."""
    if not isinstance(sides, dict):
        return [(path, "Must be an object.")]

    errors = []
    for axis, side in sides.items():
        if axis not in OBSTACLE_SIDES:
            errors.append((f"{path}.{axis}", "Unknown field."))
        elif side not in OBSTACLE_SIDES[axis]:
            errors.append((f"{path}.{axis}", f"Must be one of {', '.join(OBSTACLE_SIDES[axis])}."))
    return errors


def _validate_studs(studs):
    """{back?: [stud, ...]}: the studs marked in each wall. A missing wall, or an empty
    list, means none are marked there yet."""
    if not isinstance(studs, dict):
        return [("studs", "Must be an object.")]

    errors = []
    # One set of ids for every wall, so a stud can be named by its id alone.
    ids = set()
    for wall, studs_in_wall in studs.items():
        if wall not in STUD_WALLS:
            errors.append((f"studs.{wall}", "Unknown field."))
        elif not isinstance(studs_in_wall, list):
            errors.append((f"studs.{wall}", "Must be a list."))
        else:
            for i, stud in enumerate(studs_in_wall):
                errors.extend(_validate_stud(f"studs.{wall}.{i}", stud, ids))
    return errors


def _validate_stud(path, stud, ids):
    """{id, x, source}: one stud. x is the middle of the stud, measured along the wall
    from the left side wall. source is one of STUD_SOURCES: "estimated" is a guess from
    the usual spacing, "measured" is a stud the user found. Only a measured stud may
    take a fastener. ids holds the ids of the studs before this one, and this
    one's is added."""
    if not isinstance(stud, dict):
        return [(path, "Must be an object.")]

    errors = [(f"{path}.{key}", "Unknown field.") for key in stud if key not in STUD_KEYS]

    # Only an id that is a real string is compared with the others.
    stud_id = stud.get("id")
    if not isinstance(stud_id, str) or stud_id == "":
        errors.append((f"{path}.id", "Must be a non-empty string."))
    elif stud_id in ids:
        errors.append((f"{path}.id", "Must not repeat the id of another stud."))
    else:
        ids.add(stud_id)

    if not _is_whole(stud.get("x"), allow_zero=True):
        errors.append((f"{path}.x", "Must be a whole number of 1/32 inch, zero or more."))
    if stud.get("source") not in STUD_SOURCES:
        errors.append((f"{path}.source", f"Must be one of {', '.join(STUD_SOURCES)}."))
    return errors
