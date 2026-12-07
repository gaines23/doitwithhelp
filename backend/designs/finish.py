# Finish: what the boards are made to look like. Stored as {"color": "birch"}.
# A missing key or "" means not chosen, which is drawn as birch.
# Kept in step by hand with FINISHES in frontend/src/ui/options.jsx.

FINISH_COLORS = ("birch", "white")
FINISH_KEYS = ("color",)


def validate_finish(finish):
    """Return a list of (path, message), like validate_doors. "" means finish itself."""
    if not isinstance(finish, dict):
        return [("", "Must be an object.")]

    errors = []
    for key, value in finish.items():
        if key not in FINISH_KEYS:
            errors.append((key, "Unknown field."))
        elif value != "" and value not in FINISH_COLORS:
            errors.append((key, f"Must be one of {', '.join(FINISH_COLORS)}, or empty."))
    return errors
