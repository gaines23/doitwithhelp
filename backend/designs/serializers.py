from rest_framework import serializers

from .doors import validate_doors
from .finish import validate_finish
from .models import Design, DesignPhoto, DesignSnapshot
from .tool_profile import validate_tool_profile
from .zone import validate_zone


class DesignSer(serializers.ModelSerializer):
    owner = serializers.CharField(read_only=True)
    version = serializers.IntegerField(read_only=True)
    created_on = serializers.DateTimeField(read_only=True)
    deleted_on = serializers.DateTimeField(read_only=True)
    card_image = serializers.CharField(read_only=True) # set by the picture capture, never by autosave
    photo = serializers.SerializerMethodField()

    class Meta:
        model = Design
        fields = "__all__"

    def get_photo(self, design):
        photo = getattr(design, "photo", None)
        return DesignPhotoSer(photo).data if photo else None

    # DRF drops a key that isn't a field without an error, and autosave would then show
    # Saved for a value that was never stored. Read-only fields are fields too, so the whole
    # design that autosave sends back still passes.
    def validate(self, attrs):
        unknown = [key for key in self.initial_data if key not in self.fields]
        if unknown:
            raise serializers.ValidationError({key: "Unknown field." for key in unknown})
        return attrs

    def validate_zone(self, value):
        errors = validate_zone(value)
        if errors and errors[0][0] == "":
            raise serializers.ValidationError(errors[0][1])  # the zone itself is not an object
        if errors:
            raise serializers.ValidationError(dict(errors))
        return value

    def validate_doors(self, value):
        errors = validate_doors(value)
        if errors and errors[0][0] == "":
            raise serializers.ValidationError(errors[0][1])  # doors itself is not an object
        if errors:
            raise serializers.ValidationError(dict(errors))
        return value

    def validate_finish(self, value):
        errors = validate_finish(value)
        if errors and errors[0][0] == "":
            raise serializers.ValidationError(errors[0][1])  # finish itself is not an object
        if errors:
            raise serializers.ValidationError(dict(errors))
        return value

    def validate_tool_profile(self, value):
        errors = validate_tool_profile(value)
        if errors and errors[0][0] == "":
            raise serializers.ValidationError(errors[0][1])  # the profile itself is not an object
        if errors:
            raise serializers.ValidationError(dict(errors))
        return value

# A snapshot is checked the same way as a design, so it can only hold what a design can.
class DesignSnapshotSer(DesignSer):
    design = serializers.PrimaryKeyRelatedField(read_only=True)
    # All four must be sent: restoring a snapshot saved from an empty body would wipe the design.
    zone = serializers.JSONField()
    doors = serializers.JSONField()
    finish = serializers.JSONField()
    parts = serializers.JSONField()

    class Meta:
        model = DesignSnapshot
        fields = ("id", "design", "zone", "doors", "finish", "parts", "schema_version", "created_on")

class DesignPhotoSer(serializers.ModelSerializer):
    url = serializers.SerializerMethodField()

    class Meta:
        model = DesignPhoto
        fields = ("url", "px_width", "px_height", "corners", "created_on")

    def get_url(self, photo):
        return f"/api/designs/{photo.design_id}/photo/?v={photo.id}"

# The most ticks one build keeps, and the longest a key may be. A design has a few boxes
# for each board, so both are far above what a real build sends.
MAX_TICKS = 5000
MAX_TICK_LENGTH = 1000


# A change to the ticks of a build. Either the whole list, `ticks`, or keys to `add` and
# keys to `remove`: one box is ticked or unticked without sending the others, so two
# devices on one build do not undo each other's ticks.
class BuildProgressSer(serializers.Serializer):
    # A key is kept exactly as sent, spaces at its ends and all: it must match the box again.
    ticks = serializers.ListField(child=serializers.CharField(max_length=MAX_TICK_LENGTH, trim_whitespace=False), max_length=MAX_TICKS, required=False)
    add = serializers.ListField(child=serializers.CharField(max_length=MAX_TICK_LENGTH, trim_whitespace=False), max_length=MAX_TICKS, required=False)
    remove = serializers.ListField(child=serializers.CharField(max_length=MAX_TICK_LENGTH, trim_whitespace=False), max_length=MAX_TICKS, required=False)

    # As for a design: a key that is not a field is an error, not something dropped in silence.
    def validate(self, attrs):
        unknown = [key for key in self.initial_data if key not in self.fields]
        if unknown:
            raise serializers.ValidationError({key: "Unknown field." for key in unknown})
        if "ticks" in attrs and ("add" in attrs or "remove" in attrs):
            raise serializers.ValidationError({"ticks": "Send the whole list, or keys to add and remove, not both."})
        if not attrs:
            raise serializers.ValidationError({"ticks": "Send the whole list, or keys to add and remove."})
        return attrs

    # The ticks after this change, given the ticks before it: each key once, in the order
    # ticked, with a key that is ticked again keeping its place.
    def apply(self, before):
        data = self.validated_data
        if "ticks" in data:
            return list(dict.fromkeys(data["ticks"]))
        removed = set(data.get("remove", []))
        return list(dict.fromkeys([key for key in before if key not in removed] + data.get("add", [])))
