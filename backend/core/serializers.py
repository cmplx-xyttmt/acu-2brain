"""DRF serializers for the substrate.

One rule matters most here: `user` is NEVER client-supplied. Every serializer
stamps request.user server-side (HiddenField + CurrentUserDefault), so a
client cannot write into another user's data even by crafting payloads.
"""

from django.utils import timezone
from rest_framework import serializers

from .models import Attachment, Interest, Item, Journey, Metric, Milestone, Note, Tag


class UserStampedSerializer(serializers.ModelSerializer):
    """Base: stamps the authenticated user; exposes sync fields read-only."""

    user = serializers.HiddenField(default=serializers.CurrentUserDefault())

    class Meta:
        read_only_fields = ["created_at", "updated_at", "deleted_at"]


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
            "id", "user", "name", "description", "color",
            "items_count", "notes_count",
            "created_at", "updated_at", "deleted_at",
        ]


class ItemSerializer(UserStampedSerializer):
    class Meta(UserStampedSerializer.Meta):
        model = Item
        fields = [
            "id", "user", "interest", "title", "kind", "description",
            "created_at", "updated_at", "deleted_at",
        ]


class NoteSerializer(UserStampedSerializer):
    # Read-only in v0: the capture bar only needs {body}. Write-by-name
    # tags come with the capture UX iteration.
    tags = TagSerializer(many=True, read_only=True)

    class Meta(UserStampedSerializer.Meta):
        model = Note
        fields = [
            "id", "user", "item", "journey", "milestone", "title", "body", "tags",
            "created_at", "updated_at", "deleted_at",
        ]


class JourneySerializer(UserStampedSerializer):
    # annotated in JourneyViewSet.get_queryset
    milestones_total = serializers.IntegerField(read_only=True, default=0)
    milestones_done = serializers.IntegerField(read_only=True, default=0)

    class Meta(UserStampedSerializer.Meta):
        model = Journey
        fields = [
            "id", "user", "title", "narrative", "status", "interests",
            "milestones_total", "milestones_done",
            "created_at", "updated_at", "deleted_at",
        ]


class MilestoneSerializer(UserStampedSerializer):
    class Meta(UserStampedSerializer.Meta):
        model = Milestone
        fields = [
            "id", "user", "journey", "title", "order", "target_date", "done",
            "rebaseline_history",
            "created_at", "updated_at", "deleted_at",
        ]
        read_only_fields = UserStampedSerializer.Meta.read_only_fields + [
            "rebaseline_history"  # server-maintained, append-only
        ]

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
        return super().update(instance, validated_data)


class MetricSerializer(UserStampedSerializer):
    class Meta(UserStampedSerializer.Meta):
        model = Metric
        fields = [
            "id", "user", "journey", "name", "target", "current", "unit",
            "created_at", "updated_at", "deleted_at",
        ]


class AttachmentSerializer(UserStampedSerializer):
    class Meta(UserStampedSerializer.Meta):
        model = Attachment
        fields = [
            "id", "user", "note", "file", "original_name",
            "created_at", "updated_at", "deleted_at",
        ]
