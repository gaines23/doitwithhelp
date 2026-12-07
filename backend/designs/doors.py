# Doors: what the closet has today (current) and what it will have after the build
# (planned). A missing key or "" means not chosen, and for planned it means no change,
# so the doors after the build are planned, or current when there is no change.
# Kept in step with frontend engine/schema.js validateDoors through the shared cases
# in frontend/src/engine/fixtures/doors.json.

DOOR_TYPES = ("none", "sliding", "bifold", "hinged", "pocket", "accordion")
DOOR_KEYS = ("current", "planned")


def validate_doors(doors):
    """Return a list of (path, message), like validate_zone. "" means doors itself."""
    if not isinstance(doors, dict):
        return [("", "Must be an object.")]

    errors = []
    for key, value in doors.items():
        if key not in DOOR_KEYS:
            errors.append((key, "Unknown field."))
        elif value != "" and value not in DOOR_TYPES:
            errors.append((key, f"Must be one of {', '.join(DOOR_TYPES)}, or empty."))
    return errors
