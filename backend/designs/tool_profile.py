# Tool profile: the answers to the tool questions.
# Stored as {"tools": [...] or "unknown", "cutting": "self", "experience": "kits"}.
# A missing key means not answered yet and is treated like "unknown". The grade is
# worked out from the answers by the frontend engine and never stored.
# Kept in step with frontend engine/tools/index.js validateToolProfile through the
# shared cases in frontend/src/engine/fixtures/tool_profile.json.

TOOLS = (
    "drill",
    "level",
    "stud_finder",
    "circular_saw",
    "saw_guide",
    "pocket_hole_jig",
    "table_saw",
    "router",
)
CUTTING = ("self", "store", "unknown")  # who cuts the wood
EXPERIENCE = ("none", "kits", "built", "unknown")
PROFILE_KEYS = ("tools", "cutting", "experience")


def validate_tool_profile(profile):
    """Return a list of (path, message), like validate_doors. "" means the profile itself."""
    if not isinstance(profile, dict):
        return [("", "Must be an object.")]

    errors = []
    for key in profile:
        if key not in PROFILE_KEYS:
            errors.append((key, "Unknown field."))

    if "tools" in profile and profile["tools"] != "unknown":
        tools = profile["tools"]
        if not isinstance(tools, list):
            errors.append(("tools", 'Must be a list of tools, or "unknown".'))
        else:
            for i, tool in enumerate(tools):
                if not (isinstance(tool, str) and tool in TOOLS):
                    errors.append((f"tools.{i}", f"Must be one of {', '.join(TOOLS)}."))
                elif tools.index(tool) < i:
                    errors.append((f"tools.{i}", "Listed more than once."))

    for key, answers in (("cutting", CUTTING), ("experience", EXPERIENCE)):
        if key in profile and not (isinstance(profile[key], str) and profile[key] in answers):
            errors.append((key, f"Must be one of {', '.join(answers)}."))
    return errors
