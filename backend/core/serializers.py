"""DRF serializers for the substrate.

One rule matters most here: `user` is NEVER client-supplied. Every serializer
stamps request.user server-side (HiddenField + CurrentUserDefault), so a
client cannot write into another user's data even by crafting payloads.
"""

from django.utils import timezone
from rest_framework import serializers

from .models import Attachment, Interest, Item, Journey, Metric, Milestone, Note, Tag


class UserStampedSerializer(serializers.ModelSerializer):
    """Base: stamps the authenticated user; exposes sync fields read-only.

    Also scopes every related field's queryset to the requesting user —
    without this, a client could attach its note to ANOTHER user's item
    by guessing ids (writes were already safe via the HiddenField, but
    cross-tenant *references* were not).
    """

    user = serializers.HiddenField(default=serializers.CurrentUserDefault())

    class Meta:
        read_only_fields = ["created_at", "updated_at", "deleted_at"]
        extra_kwargs = {"body": {"allow_blank": True}}  # harmless where body doesn't exist

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        request = self.context.get("request")
        if request is None or not request.user.is_authenticated:
            return
        for field in self.fields.values():
            if isinstance(field, serializers.PrimaryKeyRelatedField) and field.queryset is not None:
                field.queryset = field.queryset.filter(user=request.user)
            elif isinstance(field, serializers.ManyRelatedField):
                child = field.child_relation
                if getattr(child, "queryset", None) is not None:
                    child.queryset = child.queryset.filter(user=request.user)


class TagSerializer(UserStampedSerializer):
    class Meta(UserStampedSerializer.Meta):
        model = Tag
        fields = ["id", "user", "name", "created_at", "updated_at", "deleted_at"]


class InterestSerializer(UserStampedSerializer):
    # annotated in InterestViewSet.get_queryset (one query, no N+1)
    items_count = serializers.IntegerField(read_only=True, default=0)
    notes_count = serializers.IntegerField(read_only=True, default=0)

    class Meta(UserStampedSerializer.Meta):
        model = Interest
        fields = [
            "id",
            "user",
            "name",
            "description",
            "color",
            "items_count",
            "notes_count",
            "created_at",
            "updated_at",
            "deleted_at",
        ]


class TagsByNameField(serializers.ListField):
    """Write: a list of tag names (created per-user on first use).
    Read: full tag objects. The capture bar sends what the user typed
    (#rust -> "rust"); nobody manages tag ids by hand."""

    child = serializers.CharField(max_length=60)

    def to_representation(self, value):
        return TagSerializer(value.all(), many=True).data


class ItemSerializer(UserStampedSerializer):
    tags = TagsByNameField(required=False)

    class Meta(UserStampedSerializer.Meta):
        model = Item
        fields = [
            "id",
            "user",
            "interest",
            "title",
            "kind",
            "description",
            "url",
            "tags",
            "created_at",
            "updated_at",
            "deleted_at",
        ]

    def _resolve_tags(self, names):
        user = self.context["request"].user
        return [
            Tag.objects.get_or_create(user=user, name=n.strip().lower())[0]
            for n in names
            if n.strip()
        ]

    def create(self, validated_data):
        names = validated_data.pop("tags", None)
        item = super().create(validated_data)
        if names:
            item.tags.set(self._resolve_tags(names))
        return item

    def update(self, instance, validated_data):
        names = validated_data.pop("tags", None)
        item = super().update(instance, validated_data)
        if names is not None:
            item.tags.set(self._resolve_tags(names))
        return item


class NoteSerializer(UserStampedSerializer):
    tags = TagsByNameField(required=False)

    class Meta(UserStampedSerializer.Meta):
        model = Note
        fields = [
            "id",
            "user",
            "item",
            "interest",
            "journey",
            "milestone",
            "title",
            "body",
            "tags",
            "created_at",
            "updated_at",
            "deleted_at",
        ]

    def _resolve_tags(self, names):
        user = self.context["request"].user
        return [
            Tag.objects.get_or_create(user=user, name=n.strip().lower())[0]
            for n in names
            if n.strip()
        ]

    def create(self, validated_data):
        names = validated_data.pop("tags", None)
        note = super().create(validated_data)
        if names:
            note.tags.set(self._resolve_tags(names))
        return note

    def update(self, instance, validated_data):
        names = validated_data.pop("tags", None)
        note = super().update(instance, validated_data)
        if names is not None:  # explicit [] clears tags
            note.tags.set(self._resolve_tags(names))
        return note


class JourneySerializer(UserStampedSerializer):
    # annotated in JourneyViewSet.get_queryset
    milestones_total = serializers.IntegerField(read_only=True, default=0)
    milestones_done = serializers.IntegerField(read_only=True, default=0)

    class Meta(UserStampedSerializer.Meta):
        model = Journey
        fields = [
            "id",
            "user",
            "title",
            "narrative",
            "status",
            "interests",
            "milestones_total",
            "milestones_done",
            "created_at",
            "updated_at",
            "deleted_at",
        ]


class MilestoneSerializer(UserStampedSerializer):
    # for the cross-journey docket view
    journey_title = serializers.CharField(source="journey.title", read_only=True)

    class Meta(UserStampedSerializer.Meta):
        model = Milestone
        fields = [
            "id",
            "user",
            "journey",
            "journey_title",
            "parent",
            "title",
            "url",
            "order",
            "target_date",
            "done",
            "rebaseline_history",
            "created_at",
            "updated_at",
            "deleted_at",
        ]
        read_only_fields = UserStampedSerializer.Meta.read_only_fields + [
            "rebaseline_history"  # server-maintained, append-only
        ]

    def validate(self, attrs):
        parent = attrs.get("parent", getattr(self.instance, "parent", None))
        journey = attrs.get("journey", getattr(self.instance, "journey", None))
        if parent is not None:
            if journey is not None and parent.journey_id != journey.id:
                raise serializers.ValidationError("parent belongs to a different journey")
            # arbitrary depth is allowed; cycles are not — walk the ancestor
            # chain and make sure we never meet ourselves
            if self.instance is not None:
                node = parent
                while node is not None:
                    if node.id == self.instance.id:
                        raise serializers.ValidationError("a waypoint cannot be its own ancestor")
                    node = node.parent
        # a parent with children has DERIVED done — reject direct toggles
        if (
            self.instance is not None
            and "done" in attrs
            and attrs["done"] != self.instance.done
            and self.instance.children.exists()
        ):
            raise serializers.ValidationError(
                "this waypoint's completion is derived from its sub-waypoints"
            )
        return attrs

    def create(self, validated_data):
        instance = super().create(validated_data)
        instance.propagate_done_upward()  # a fresh undone child can reopen ancestors
        return instance

    def update(self, instance, validated_data):
        """Changing a set target_date is a re-baseline: record it, never shame it."""
        new_date = validated_data.get("target_date", instance.target_date)
        if instance.target_date and new_date != instance.target_date:
            instance.rebaseline_history.append(
                {
                    "from": str(instance.target_date),
                    "to": str(new_date) if new_date else None,
                    "at": timezone.now().isoformat(),
                }
            )
        instance = super().update(instance, validated_data)
        instance.propagate_done_upward()  # derived-done cascades: task -> day -> week -> month
        return instance


class MetricSerializer(UserStampedSerializer):
    class Meta(UserStampedSerializer.Meta):
        model = Metric
        fields = [
            "id",
            "user",
            "journey",
            "name",
            "target",
            "current",
            "unit",
            "created_at",
            "updated_at",
            "deleted_at",
        ]


class AttachmentSerializer(UserStampedSerializer):
    class Meta(UserStampedSerializer.Meta):
        model = Attachment
        fields = [
            "id",
            "user",
            "note",
            "file",
            "original_name",
            "created_at",
            "updated_at",
            "deleted_at",
        ]
