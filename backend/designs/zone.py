# Zone shape. Checks structure only, never buildability: a design that can't be
# built must still save. Kept in step with frontend engine/schema.js validateZone
# through the shared cases in frontend/src/engine/fixtures/zone.json.

ZONE_DIMENSIONS = ("width", "height", "depth")
ZONE_SOURCES = ("estimated", "entered", "measured")
ZONE_KEYS = (*ZONE_DIMENSIONS, "obstacles", "studs")
DIMENSION_KEYS = ("value", "source")


def _is_positive_whole(value):
    # bool is a subclass of int in Python; JSON true must not pass as 1.
    if isinstance(value, bool):
        return False
    # A float like 2304.0 passes: in JS it is indistinguishable from 2304.
    if isinstance(value, float):
        return value.is_integer() and value > 0
    return isinstance(value, int) and value > 0


def validate_zone(zone):
    """Return a list of (path, message). An empty list means the zone is valid.

    Paths are dotted, e.g. "width.value"; "" means the zone itself.
    """
    if not isinstance(zone, dict):
        return [("", "Must be an object.")]

    errors = [(key, "Unknown field.") for key in zone if key not in ZONE_KEYS]

    for dim in ZONE_DIMENSIONS:
        if dim in zone:
            errors.extend(_validate_dimension(dim, zone[dim]))

    # Obstacle and stud shapes are defined with the Check and measure step.
    if "obstacles" in zone and not isinstance(zone["obstacles"], list):
        errors.append(("obstacles", "Must be a list."))
    if "studs" in zone and not isinstance(zone["studs"], dict):
        errors.append(("studs", "Must be an object."))
    return errors


def _validate_dimension(dim, d):
    """{value, source}: value is a positive integer in 1/32" or None when not entered
    yet, and source is None exactly when value is None."""
    if not isinstance(d, dict):
        return [(dim, "Must be an object with value and source.")]

    errors = [(f"{dim}.{key}", "Unknown field.") for key in d if key not in DIMENSION_KEYS]

    has_value = "value" in d
    value = d.get("value")
    if not has_value:
        errors.append((f"{dim}.value", "Required."))
    elif value is not None and not _is_positive_whole(value):
        errors.append((f"{dim}.value", "Must be a positive whole number of 1/32 inch, or null."))

    if "source" not in d:
        errors.append((f"{dim}.source", "Required."))
    elif has_value and value is None:
        if d["source"] is not None:
            errors.append((f"{dim}.source", "Must be null when value is null."))
    elif d["source"] not in ZONE_SOURCES:
        errors.append((f"{dim}.source", f"Must be one of {', '.join(ZONE_SOURCES)}."))
    return errors
