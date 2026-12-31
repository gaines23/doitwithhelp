from django.urls import path

from .photo_corners import DesignPhotoCornersView
from .photo_reading import DesignPhotoReadingView
from .views import *

urlpatterns = [
    path("", DesignListView.as_view(), name="designs"),
    path("<int:id>/", DesignDetailsView.as_view(), name="design_id"),
    path("<int:id>/<int:version>/", DesignVersionView.as_view(), name="design_id_version"),
    path("<int:id>/snapshots/", DesignSnapshotListView.as_view(), name="design_snapshots"),
    path("<int:id>/progress/", DesignProgressView.as_view(), name="design_progress"),
    path("<int:id>/photo/", DesignPhotoView.as_view(), name="design_photo"),
    path("<int:id>/photo/reading/", DesignPhotoReadingView.as_view(), name="design_photo_reading"),
    path("<int:id>/photo/corners/", DesignPhotoCornersView.as_view(), name="design_photo_corners"),
]