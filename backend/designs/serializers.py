from rest_framework import serializers

from .doors import validate_doors
from .models import Design
from .zone import validate_zone


class DesignSer(serializers.ModelSerializer):
    owner = serializers.CharField(read_only=True)
    version = serializers.IntegerField(read_only=True)
    created_on = serializers.DateTimeField(read_only=True)
    deleted_on = serializers.DateTimeField(read_only=True)
    snapshot = serializers.CharField(read_only=True)  # set by snapshot capture, never by autosave

    class Meta:
        model = Design
        fields = "__all__"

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