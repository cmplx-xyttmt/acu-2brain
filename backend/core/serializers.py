"""DRF serializers for the substrate.

One rule matters most here: `user` is NEVER client-supplied. Every serializer
stamps request.user server-side (HiddenField + CurrentUserDefault), so a
client cannot write into another user's data even by crafting payloads.
"""

from rest_framework import serializers

from .models import Attachment, Interest, Item, Note, Tag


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
            "id", "user", "item", "title", "body", "tags",
            "created_at", "updated_at", "deleted_at",
        ]


class AttachmentSerializer(UserStampedSerializer):
    class Meta(UserStampedSerializer.Meta):
        model = Attachment
        fields = [
            "id", "user", "note", "file", "original_name",
            "created_at", "updated_at", "deleted_at",
        ]
