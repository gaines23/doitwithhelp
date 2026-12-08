# Finish: what the boards and rods are made to look like.
# Stored as {"color": "birch", "rod": "metal"}.
# A missing key or "" means not chosen, which is drawn as birch boards and metal rods.
# Kept in step by hand with FINISHES and ROD_MATERIALS in frontend/src/ui/options.jsx.

FINISH_COLORS = ("birch", "white")
ROD_MATERIALS = ("metal", "wood")  # one choice for every rod in the design

# Each key a finish can hold, and the values it can take.
FINISH_VALUES = {"color": FINISH_COLORS, "rod": ROD_MATERIALS}


def validate_finish(finish):
    """Return a list of (path, message), like validate_doors. "" means finish itself."""
    if not isinstance(finish, dict):
        return [("", "Must be an object.")]

    errors = []
    for key, value in finish.items():
        if key not in FINISH_VALUES:
            errors.append((key, "Unknown field."))
        elif value != "" and value not in FINISH_VALUES[key]:
            errors.append((key, f"Must be one of {', '.join(FINISH_VALUES[key])}, or empty."))
    return errors
