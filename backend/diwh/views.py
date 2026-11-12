from django.conf import settings
from django.db import OperationalError, connection
from django.http import Http404, HttpResponse
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView


def check_db():
    with connection.cursor() as cursor:
        cursor.execute("SELECT 1")
        cursor.fetchone()


class HealthView(APIView):
    authentication_classes = ()
    permission_classes = (AllowAny,)

    def get(self, request):
        try:
            check_db()
        except OperationalError:
            return Response({"status": "error", "db": False}, status=503)
        return Response({"status": "ok", "db": True})


def spa_index(request):
    index = settings.FRONTEND_DIST / "index.html"
    if not index.exists():
        raise Http404("The frontend build is not present. In dev, Vite serves it on :5175.")
    response = HttpResponse(index.read_bytes(), content_type="text/html")
    response["Cache-Control"] = "no-cache"
    return response
