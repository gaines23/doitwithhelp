from django.db import transaction
from django.db.models import F
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.authentication import SessionAuthentication
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import BuildProgress, Design
from .serializers import MAX_TICKS, BuildProgressSer, DesignSer, DesignSnapshotSer


class DesignListView(APIView):
    authentication_classes = (SessionAuthentication,)

    def get(self, request):
        designs = Design.objects.filter(owner=request.user, deleted_on__isnull=True).order_by("-updated_on")
        ser = DesignSer(designs, many=True).data
        return Response({"designs": ser}, status=status.HTTP_200_OK)

    def post(self, request):
        serializer = DesignSer(data=request.data)
        if serializer.is_valid():
            obj = serializer.save(owner=request.user)
            return Response(DesignSer(obj).data, status=status.HTTP_200_OK)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

class DesignDetailsView(APIView):
    authentication_classes = (SessionAuthentication,)

    def get(self, request, id):
        design = get_object_or_404(Design, owner=request.user, deleted_on__isnull=True, id=id)
        ser = DesignSer(design).data    
        return Response(ser, status=status.HTTP_200_OK)

    def delete(self, request, id):
        design = get_object_or_404(Design, owner=request.user, deleted_on__isnull=True, id=id)
        design.deleted_on = timezone.now()
        design.save(update_fields=["deleted_on"])
        return Response(status=status.HTTP_204_NO_CONTENT)

# PUT has its own URL (with the version), so it gets its own view.
# Sharing one view made GET/DELETE on /<id>/<version>/ and PUT on /<id>/ crash with a 500.
class DesignVersionView(APIView):
    authentication_classes = (SessionAuthentication,)

    def put(self, request, id, version):
        with transaction.atomic():
            rows = Design.objects.filter(
                                owner=request.user, 
                                deleted_on__isnull=True, 
                                id=id, 
                                version=version
                            ).update(
                                version=F("version") + 1
                            )
            if rows == 0:
                return Response({"detail": "Updated in other tab"}, status=status.HTTP_409_CONFLICT)

            design = Design.objects.get(id=id)
            ser = DesignSer(design, data=request.data, partial=True)
            ser.is_valid(raise_exception=True)
            ser.save()
            return Response(ser.data, status=status.HTTP_200_OK)

class DesignSnapshotListView(APIView):
    authentication_classes = (SessionAuthentication,)

    def get(self, request, id):
        design = get_object_or_404(Design, owner=request.user, deleted_on__isnull=True, id=id)
        snapshots = design.snapshots.filter(deleted_on__isnull=True).order_by("-created_on")
        ser = DesignSnapshotSer(snapshots, many=True).data
        return Response({"snapshots": ser}, status=status.HTTP_200_OK)

    def post(self, request, id):
        design = get_object_or_404(Design, owner=request.user, deleted_on__isnull=True, id=id)
        serializer = DesignSnapshotSer(data=request.data)
        if serializer.is_valid():
            obj = serializer.save(design=design)
            return Response(DesignSnapshotSer(obj).data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST) 

# The boxes the signed-in user has ticked on the instructions of one of their designs.
class DesignProgressView(APIView):
    authentication_classes = (SessionAuthentication,)

    def get(self, request, id):
        design = get_object_or_404(Design, owner=request.user, deleted_on__isnull=True, id=id)
        progress = BuildProgress.objects.filter(design=design, user=request.user).first()
        return Response({"ticks": progress.ticks if progress else []}, status=status.HTTP_200_OK)

    def put(self, request, id):
        design = get_object_or_404(Design, owner=request.user, deleted_on__isnull=True, id=id)
        ser = BuildProgressSer(data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        # The row is locked while it is changed, so two ticks sent at once are both kept.
        with transaction.atomic():
            progress, _ = BuildProgress.objects.select_for_update().get_or_create(design=design, user=request.user)
            ticks = ser.apply(progress.ticks)
            if len(ticks) > MAX_TICKS:
                return Response({"add": [f"A build keeps {MAX_TICKS} ticks at most."]}, status=status.HTTP_400_BAD_REQUEST)
            progress.ticks = ticks
            progress.save(update_fields=["ticks", "updated_on"])
        return Response({"ticks": progress.ticks}, status=status.HTTP_200_OK)
