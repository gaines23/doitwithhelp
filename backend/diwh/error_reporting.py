import re

from django.views.debug import SafeExceptionReporterFilter

# Matches a URL with a password in it, such as postgres://user:password@host/db.
_URL_WITH_PASSWORD = re.compile(r"://[^/\s:@]+:[^/\s@]+@")


class DiwhExceptionReporterFilter(SafeExceptionReporterFilter):
    """Also hides connection strings on error pages.

    Django masks settings and environment variables only by name (KEY, SECRET, PASS, ...),
    so DATABASE_URL was shown with its password in plain text.
    """

    def cleanse_setting(self, key, value):
        if isinstance(value, str) and _URL_WITH_PASSWORD.search(value):
            return self.cleansed_substitute
        return super().cleanse_setting(key, value)
