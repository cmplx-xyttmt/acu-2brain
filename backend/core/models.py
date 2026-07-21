"""Core substrate models: the sacred note substrate (plan.md §5 Phase 0).

Every model inherits SyncModel, which carries the three fields the whole
architecture leans on (system-design.md §4.1):

- user       -> multi-tenant-ready even though it's single-user today
- updated_at -> the clock last-write-wins sync compares in Phase 1
- deleted_at -> soft-delete tombstone, so a deletion can propagate to
                other devices; synced rows are never hard-deleted
"""

from django.conf import settings
from django.db import models
from django.db.models.functions import Now


class SyncQuerySet(models.QuerySet):
    """Queryset whose delete() tombstones instead of removing rows."""

    def delete(self):
        return self.update(deleted_at=Now())

    def hard_delete(self):
        return super().delete()

    def alive(self):
        return self.filter(deleted_at__isnull=True)

    def dead(self):
        return self.filter(deleted_at__isnull=False)


class SyncManager(models.Manager):
    """Default manager hides tombstoned rows; use `all_objects` to see them."""

    def get_queryset(self):
        return SyncQuerySet(self.model, using=self._db).alive()


class SyncModel(models.Model):
    """Abstract base for every synced record (see module docstring)."""

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="%(class)ss",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    # NOTE: auto_now is correct for Phase 0 (server is the only writer).
    # In Phase 1 the /sync endpoint must write client-supplied timestamps,
    # which auto_now would clobber — revisit then (tracked in plan §5 Phase 1).
    updated_at = models.DateTimeField(auto_now=True)
    deleted_at = models.DateTimeField(null=True, blank=True)

    objects = SyncManager()
    all_objects = SyncQuerySet.as_manager()  # includes tombstones

    class Meta:
        abstract = True

    def delete(self, using=None, keep_parents=False):
        """Soft delete: set the tombstone. Use hard_delete() to truly remove."""
        self.deleted_at = Now()
        self.save(update_fields=["deleted_at"])

    def hard_delete(self, using=None, keep_parents=False):
        super().delete(using=using, keep_parents=keep_parents)


class Interest(SyncModel):
    """Top-level thing I care about: a hobby, a learning track, a curiosity."""

    name = models.CharField(max_length=120)
    description = models.TextField(blank=True)
    # Verdant Glass meaning-coding: each interest gets an accent colour dot.
    color = models.CharField(max_length=7, default="#2E8659")  # hex

    class Meta:
        constraints = [
            # Unique per user — but only among live rows, so a name can be
            # reused after its old bearer was tombstoned (partial index).
            models.UniqueConstraint(
                fields=["user", "name"],
                condition=models.Q(deleted_at__isnull=True),
                name="unique_live_interest_name_per_user",
            ),
        ]
        ordering = ["name"]

    def __str__(self):
        return self.name


class Item(SyncModel):
    """Concrete thing inside an Interest: a project, book, resource, subtopic."""

    class Kind(models.TextChoices):
        PROJECT = "project"
        BOOK = "book"
        RESOURCE = "resource"
        SUBTOPIC = "subtopic"
        OTHER = "other"

    interest = models.ForeignKey(Interest, on_delete=models.CASCADE, related_name="items")
    title = models.CharField(max_length=200)
    kind = models.CharField(max_length=20, choices=Kind.choices, default=Kind.OTHER)
    description = models.TextField(blank=True)

    class Meta:
        ordering = ["-updated_at"]

    def __str__(self):
        return self.title


class Tag(SyncModel):
    """Folksonomy label, many-to-many on Notes and Items."""

    name = models.CharField(max_length=60)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["user", "name"],
                condition=models.Q(deleted_at__isnull=True),
                name="unique_live_tag_name_per_user",
            ),
        ]
        ordering = ["name"]

    def __str__(self):
        return self.name


class Note(SyncModel):
    """Freeform markdown text — the atom of the whole system.

    Attached to an Item, or standalone (item is nullable). The embedding
    column arrives by migration in Phase 2; the schema stays note-shaped.
    """

    item = models.ForeignKey(
        Item, null=True, blank=True, on_delete=models.SET_NULL, related_name="notes"
    )
    title = models.CharField(max_length=200, blank=True)
    body = models.TextField()
    tags = models.ManyToManyField(Tag, blank=True, related_name="notes")

    class Meta:
        ordering = ["-updated_at"]

    def __str__(self):
        return self.title or self.body[:60]


class Attachment(SyncModel):
    """File/image on a Note. Local filesystem now; Cloudflare R2 after deploy."""

    note = models.ForeignKey(Note, on_delete=models.CASCADE, related_name="attachments")
    file = models.FileField(upload_to="attachments/%Y/%m/")
    original_name = models.CharField(max_length=255, blank=True)

    def __str__(self):
        return self.original_name or self.file.name
