from django.urls import path

from .views import *

urlpatterns = [
    path("", DesignListView.as_view(), name="designs"),
    path("<int:id>/", DesignDetailsView.as_view(), name="design_id"),
    path("<int:id>/<int:version>/", DesignVersionView.as_view(), name="design_id_version"),
    path("<int:id>/snapshots/", DesignSnapshotListView.as_view(), name="design_snapshots"),
    path("<int:id>/progress/", DesignProgressView.as_view(), name="design_progress"),
]