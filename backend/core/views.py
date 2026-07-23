"""API viewsets — thin by design (business logic belongs in services later).

Scoping rule: get_queryset filters to request.user, always. Combined with
the serializers' HiddenField user stamp, the API is single-tenant per
request even though the schema is multi-tenant-ready.
"""

from django.contrib.postgres.search import SearchQuery, SearchRank, SearchVector
from django.db.models import Count, Q
from django.http import HttpResponse
from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Attachment, Interest, Item, Journey, Metric, Milestone, Note, Tag
from .serializers import (
    AttachmentSerializer,
    InterestSerializer,
    ItemSerializer,
    JourneySerializer,
    MetricSerializer,
    MilestoneSerializer,
    NoteSerializer,
    TagSerializer,
)
from .services import export_all, journey_to_markdown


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
                items_count=Count("items", filter=Q(items__deleted_at__isnull=True), distinct=True),
                notes_count=Count(
                    "items__notes",
                    filter=Q(
                        items__notes__deleted_at__isnull=True,
                        items__deleted_at__isnull=True,
                    ),
                    distinct=True,
                )
                # + notes attached to the interest directly (no item)
                + Count(
                    "notes",
                    filter=Q(notes__deleted_at__isnull=True),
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
        journey = self.request.query_params.get("journey")
        if item:
            qs = qs.filter(item_id=item)
        if interest:  # directly attached, or through a live (non-tombstoned) item
            qs = qs.filter(
                Q(interest_id=interest)
                | Q(item__interest_id=interest, item__deleted_at__isnull=True)
            )
        if journey:  # reviews + notes linked to this journey
            qs = qs.filter(journey_id=journey)
        return qs


class JourneyViewSet(UserScopedViewSet):
    queryset = Journey.objects.all()
    serializer_class = JourneySerializer

    def get_queryset(self):
        return (
            super()
            .get_queryset()
            .annotate(
                # top-level waypoints only — 0/6 months, not 0/40 tasks
                milestones_total=Count(
                    "milestones",
                    filter=Q(
                        milestones__deleted_at__isnull=True,
                        milestones__parent__isnull=True,
                    ),
                    distinct=True,
                ),
                milestones_done=Count(
                    "milestones",
                    filter=Q(
                        milestones__deleted_at__isnull=True,
                        milestones__parent__isnull=True,
                        milestones__done=True,
                    ),
                    distinct=True,
                ),
            )
            .order_by("-updated_at")  # aggregation drops Meta.ordering
        )

    @action(detail=True, methods=["get"])
    def export(self, request, pk=None):
        """Standalone markdown snapshot — paste into an AI agent or a repo."""
        journey = self.get_object()
        md = journey_to_markdown(journey)
        return HttpResponse(md, content_type="text/markdown; charset=utf-8")


class MilestoneViewSet(UserScopedViewSet):
    queryset = Milestone.objects.all()
    serializer_class = MilestoneSerializer

    def get_queryset(self):
        qs = super().get_queryset().select_related("journey")  # journey_title, no N+1
        journey = self.request.query_params.get("journey")
        due = self.request.query_params.get("due")  # docket: tasks for a day
        if journey:
            qs = qs.filter(journey_id=journey)
        if due:
            qs = qs.filter(target_date=due)
        if self.request.query_params.get("leaves"):
            # docket shows actionable tasks, not derived containers:
            # exclude milestones that have live children
            qs = (
                qs.annotate(
                    live_children=Count("children", filter=Q(children__deleted_at__isnull=True))
                )
                .filter(live_children=0)
                .order_by("order", "id")
            )  # annotate drops Meta.ordering
        return qs

    def perform_destroy(self, instance):
        super().perform_destroy(instance)  # tombstone
        instance.propagate_done_upward()  # removing the last undone child can complete ancestors


class MetricViewSet(UserScopedViewSet):
    queryset = Metric.objects.all()
    serializer_class = MetricSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        journey = self.request.query_params.get("journey")
        if journey:
            qs = qs.filter(journey_id=journey)
        return qs


class AttachmentViewSet(UserScopedViewSet):
    queryset = Attachment.objects.all()
    serializer_class = AttachmentSerializer


class SearchView(APIView):
    """Cross-entity search: Postgres FTS over notes (title weighted above
    body), plain icontains for the small title-only entities. Computed
    on the fly — a GIN index joins in Phase 2 alongside embeddings."""

    def get(self, request):
        q = request.query_params.get("q", "").strip()
        if not q:
            return Response({"notes": [], "items": [], "interests": []})
        user = request.user
        vector = SearchVector("title", weight="A") + SearchVector("body", weight="B")
        query = SearchQuery(q)
        notes = (
            Note.objects.filter(user=user)
            .annotate(rank=SearchRank(vector, query))
            .filter(Q(rank__gt=0) | Q(title__icontains=q) | Q(body__icontains=q))
            .order_by("-rank")[:20]
        )
        items = Item.objects.filter(user=user, title__icontains=q)[:10]
        interests = Interest.objects.filter(user=user, name__icontains=q)[:10]
        ctx = {"request": request}
        return Response(
            {
                "notes": NoteSerializer(notes, many=True, context=ctx).data,
                "items": ItemSerializer(items, many=True, context=ctx).data,
                "interests": InterestSerializer(interests, many=True, context=ctx).data,
            }
        )


class ExportAllView(APIView):
    """GET /api/export/ — the whole account as one JSON document."""

    def get(self, request):
        return Response(export_all(request.user))
