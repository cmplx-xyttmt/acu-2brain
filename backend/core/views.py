"""API viewsets — thin by design (business logic belongs in services later).

Scoping rule: get_queryset filters to request.user, always. Combined with
the serializers' HiddenField user stamp, the API is single-tenant per
request even though the schema is multi-tenant-ready.
"""

from django.db.models import Count, Q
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

    def get_queryset(self):
        # counts computed in one query (annotate), not per-row (no N+1);
        # only live children count (matching what the API shows)
        return (
            super()
            .get_queryset()
            .annotate(
                items_count=Count(
                    "items", filter=Q(items__deleted_at__isnull=True), distinct=True
                ),
                notes_count=Count(
                    "items__notes",
                    filter=Q(items__notes__deleted_at__isnull=True),
                    distinct=True,
                ),
            )
            # aggregation drops Meta.ordering (GROUP BY hygiene) — restore
            # it explicitly or pagination order is nondeterministic
            .order_by("name")
        )


class ItemViewSet(UserScopedViewSet):
    queryset = Item.objects.all()
    serializer_class = ItemSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        # explicit query-param filtering (no django-filter dep yet)
        interest = self.request.query_params.get("interest")
        if interest:
            qs = qs.filter(interest_id=interest)
        return qs


class TagViewSet(UserScopedViewSet):
    queryset = Tag.objects.all()
    serializer_class = TagSerializer


class NoteViewSet(UserScopedViewSet):
    queryset = Note.objects.all()
    serializer_class = NoteSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        item = self.request.query_params.get("item")
        interest = self.request.query_params.get("interest")
        if item:
            qs = qs.filter(item_id=item)
        if interest:  # notes reach an interest through their item
            qs = qs.filter(item__interest_id=interest)
        return qs


class AttachmentViewSet(UserScopedViewSet):
    queryset = Attachment.objects.all()
    serializer_class = AttachmentSerializer
