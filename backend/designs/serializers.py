from rest_framework import serializers
from .models import Design

class DesignSer(serializers.ModelSerializer):
    owner = serializers.CharField(read_only=True)
    version = serializers.IntegerField(read_only=True)
    created_on = serializers.DateTimeField(read_only=True)
    deleted_on = serializers.DateTimeField(read_only=True)

    class Meta:
        model = Design
        fields = "__all__"

    def validate_zone(self, value):
        if not isinstance(value, dict):
            raise serializers.ValidationError("Must be an object.")
        return value