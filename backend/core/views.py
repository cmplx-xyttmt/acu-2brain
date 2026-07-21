"""API viewsets — thin by design (business logic belongs in services later).

Scoping rule: get_queryset filters to request.user, always. Combined with
the serializers' HiddenField user stamp, the API is single-tenant per
request even though the schema is multi-tenant-ready.
"""

from rest_framework import viewsets

from .models import Attachment, Interest, Item, Note, Tag
from .serializers import (
    AttachmentSerializer,
    InterestSerializer,
    ItemSerializer,
    NoteSerializer,
    TagSerializer,
)


class UserScopedViewSet(viewsets.ModelViewSet):
    """CRUD over the caller's own rows. delete() tombstones (SyncModel)."""

    def get_queryset(self):
        # .objects already hides tombstones (SyncManager)
        return self.queryset.filter(user=self.request.user)


class InterestViewSet(UserScopedViewSet):
    queryset = Interest.objects.all()
    serializer_class = InterestSerializer


class ItemViewSet(UserScopedViewSet):
    queryset = Item.objects.all()
    serializer_class = ItemSerializer


class TagViewSet(UserScopedViewSet):
    queryset = Tag.objects.all()
    serializer_class = TagSerializer


class NoteViewSet(UserScopedViewSet):
    queryset = Note.objects.all()
    serializer_class = NoteSerializer


class AttachmentViewSet(UserScopedViewSet):
    queryset = Attachment.objects.all()
    serializer_class = AttachmentSerializer
