from django.conf import settings
from django.db import models


# Create your models here.
class Design(models.Model):
    class Step(models.TextChoices):
        DESIGN = "design"
        CHECK = "check"
        TOOLS = "tools"
        MATERIALS = "materials"
        INSTRUCTIONS = "instructions"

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

    class Meta:
        db_table = "design"
        indexes = (models.Index(fields=["owner", "deleted_on"]),)