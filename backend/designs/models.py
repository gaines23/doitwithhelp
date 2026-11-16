from django.db import models
from django.conf import settings

# Create your models here.
class Design(models.Model):
    owner = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="designs",
    )
    name = models.CharField(max_length=200)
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

    class Meta:
        db_table = "design"
        indexes = [models.Index(fields=["owner", "deleted_on"])]