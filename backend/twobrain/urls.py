"""URL configuration — admin + the /api/ router every client shares."""

from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.urls import include, path
from rest_framework import routers
from rest_framework_simplejwt.views import TokenObtainPairView, TokenRefreshView

from core.views import (
    AttachmentViewSet,
    ExportAllView,
    InterestViewSet,
    ItemViewSet,
    JourneyViewSet,
    MetricViewSet,
    MilestoneViewSet,
    NoteViewSet,
    SearchView,
    TagViewSet,
)

router = routers.DefaultRouter()
router.register("interests", InterestViewSet)
router.register("items", ItemViewSet)
router.register("tags", TagViewSet)
router.register("notes", NoteViewSet)
router.register("attachments", AttachmentViewSet)
router.register("journeys", JourneyViewSet)
router.register("milestones", MilestoneViewSet)
router.register("metrics", MetricViewSet)

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/", include(router.urls)),
    path("api/search/", SearchView.as_view(), name="search"),
    path("api/export/", ExportAllView.as_view(), name="export_all"),
    # JWT — the auth contract all clients (web/desktop/mobile) share
    path("api/auth/token/", TokenObtainPairView.as_view(), name="token_obtain_pair"),
    path("api/auth/token/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    # session login/logout for DRF's browsable API (dev convenience)
    path("api/auth/", include("rest_framework.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
