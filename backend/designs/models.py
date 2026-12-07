from django.conf import settings
from django.db import models


# Create your models here.
class Design(models.Model):
    # Keys and order match NEXT_STEP in frontend/src/steps.jsx.
    class Step(models.TextChoices):
        DESIGN = "design"
        TOOLS = "tools", "Tools & Materials"
        INSTRUCTIONS = "instructions"

    # The kind of space, picked when starting a design. Values match the default images
    # in frontend/public/defaults/space-<value>.svg and the keys of SPACES in frontend/src/spaces.js.
    class Space(models.TextChoices):
        CLOSET = "closet"
        BATHROOM = "bathroom"
        BEDROOM = "bedroom"
        ENTRYWAY = "entryway"
        GARAGE = "garage"
        KITCHEN = "kitchen"
        LAUNDRY = "laundry"
        WALL_SHELVING = "wall-shelving"

    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="designs",
    )
    name = models.CharField(max_length=200)
    # One-line goal shown to the user, e.g. "Update bathroom closet for more storage".
    # The user can edit it. Milestone 10: DiwhAIService's photo call suggests one when empty.
    description = models.CharField(max_length=256, blank=True, default="")
    zone = models.JSONField(default=dict, blank=True)
    doors = models.JSONField(default=dict, blank=True)
    finish = models.JSONField(default=dict, blank=True)
    tool_profile = models.JSONField(default=dict, blank=True)
    parts = models.JSONField(default=list, blank=True)
    schema_version = models.IntegerField(default=1)
    version = models.IntegerField(default=1)
    created_on = models.DateTimeField(auto_now_add=True)
    updated_on = models.DateTimeField(auto_now=True)
    deleted_on = models.DateTimeField(blank=True, null=True)
    step = models.CharField(max_length=20, choices=Step.choices, default=Step.DESIGN)
    space = models.CharField(max_length=20, choices=Space.choices, default=Space.CLOSET)
    card_image = models.CharField(max_length=500, blank=True, default="")

    class Meta:
        db_table = "design"
        indexes = (models.Index(fields=["owner", "deleted_on"]),)

# A copy of a design that the user saved on purpose, to go back to later.
class DesignSnapshot(models.Model):
    design = models.ForeignKey(Design, on_delete=models.CASCADE, related_name="snapshots")
    zone = models.JSONField(default=dict, blank=True)
    doors = models.JSONField(default=dict, blank=True)
    finish = models.JSONField(default=dict, blank=True)
    parts = models.JSONField(default=list, blank=True)
    schema_version = models.IntegerField(default=1)
    created_on = models.DateTimeField(auto_now_add=True)
    deleted_on = models.DateTimeField(blank=True, null=True)

    class Meta:
        db_table = "design_snapshot"
