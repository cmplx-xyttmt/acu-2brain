"""Admin registrations — the free power-user backdoor (plan.md Phase 0).

Registered against all_objects so tombstoned rows stay visible/recoverable
here even though the API's default manager hides them.
"""

from django.contrib import admin

from .models import Attachment, Interest, Item, Journey, Metric, Milestone, Note, Tag


class SyncAdmin(admin.ModelAdmin):
    list_filter = ("deleted_at",)
    readonly_fields = ("created_at", "updated_at", "deleted_at")

    def get_queryset(self, request):
        return self.model.all_objects.get_queryset()


@admin.register(Interest)
class InterestAdmin(SyncAdmin):
    list_display = ("name", "color", "user", "updated_at", "deleted_at")


@admin.register(Item)
class ItemAdmin(SyncAdmin):
    list_display = ("title", "interest", "kind", "updated_at", "deleted_at")
    list_filter = ("kind", "deleted_at")


@admin.register(Tag)
class TagAdmin(SyncAdmin):
    list_display = ("name", "user", "deleted_at")


@admin.register(Note)
class NoteAdmin(SyncAdmin):
    list_display = ("__str__", "item", "updated_at", "deleted_at")
    search_fields = ("title", "body")


@admin.register(Attachment)
class AttachmentAdmin(SyncAdmin):
    list_display = ("original_name", "note", "updated_at", "deleted_at")


@admin.register(Journey)
class JourneyAdmin(SyncAdmin):
    list_display = ("title", "status", "user", "updated_at", "deleted_at")
    list_filter = ("status", "deleted_at")


@admin.register(Milestone)
class MilestoneAdmin(SyncAdmin):
    list_display = ("title", "journey", "order", "target_date", "done", "deleted_at")
    list_filter = ("done", "deleted_at")


@admin.register(Metric)
class MetricAdmin(SyncAdmin):
    list_display = ("name", "journey", "current", "target", "unit", "deleted_at")
