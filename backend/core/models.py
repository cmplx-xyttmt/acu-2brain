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
    url = models.URLField(blank=True)  # canonical link for books/resources/articles
    tags = models.ManyToManyField("Tag", blank=True, related_name="items")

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
    # a note can also attach to an interest directly (no item required) —
    # "a thought about Rust generally, not about a specific book"
    interest = models.ForeignKey(
        Interest, null=True, blank=True, on_delete=models.SET_NULL, related_name="notes"
    )
    # journey linkage (DR-13): a weekly review is just a Note with journey set;
    # a note can also point at the milestone it serves. Strings because
    # Journey/Milestone are defined below Note in this module.
    journey = models.ForeignKey(
        "Journey", null=True, blank=True, on_delete=models.SET_NULL, related_name="notes"
    )
    milestone = models.ForeignKey(
        "Milestone", null=True, blank=True, on_delete=models.SET_NULL, related_name="notes"
    )
    title = models.CharField(max_length=200, blank=True)
    body = models.TextField(blank=True)  # blank = long-form note started in the editor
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


class Journey(SyncModel):
    """A goal spanning one or more Interests (DR-13).

    An overlay, not a container: it *references* interests (many-to-many)
    and its reviews are ordinary Notes attached via Note.journey — the
    substrate is never forked. Anti-shame lifecycle: parking and closing
    out are first-class, honest outcomes, not failures.
    """

    class Status(models.TextChoices):
        ACTIVE = "active"
        PARKED = "parked"
        DONE = "done"
        CLOSED_OUT = "closed_out"  # deliberately wrapped up unfinished — a valid end

    title = models.CharField(max_length=200)
    narrative = models.TextField(blank=True)  # the why/what, markdown
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.ACTIVE)
    interests = models.ManyToManyField(Interest, blank=True, related_name="journeys")

    class Meta:
        ordering = ["-updated_at"]

    def __str__(self):
        return self.title


class Milestone(SyncModel):
    """Ordered step in a Journey. Slipping a date is a recorded re-plan
    (rebaseline_history), never a red "overdue" wall.

    Arbitrary-depth nesting (month → week → day → task, or anything else):
    parent FK with a serializer-side cycle guard. A node with children has
    DERIVED `done`: it auto-completes when its last live child completes,
    un-completes when a child is unchecked, and the change PROPAGATES
    upward (task completes the day, which may complete the week, which
    may complete the month) — see propagate_done_upward.
    """

    journey = models.ForeignKey(Journey, on_delete=models.CASCADE, related_name="milestones")
    parent = models.ForeignKey(
        "self", null=True, blank=True, on_delete=models.CASCADE, related_name="children"
    )
    title = models.CharField(max_length=300)
    url = models.URLField(blank=True)  # e.g. the LeetCode problem, the chapter
    order = models.PositiveIntegerField(default=0)
    target_date = models.DateField(null=True, blank=True)
    done = models.BooleanField(default=False)
    # append-only: [{"from": "2026-10-06", "to": "2026-11-01", "at": "..."}]
    rebaseline_history = models.JSONField(default=list, blank=True)

    class Meta:
        ordering = ["order", "id"]

    def __str__(self):
        return self.title

    def refresh_done_from_children(self) -> bool:
        """Derived-done rule for THIS node; returns True if `done` flipped.
        `children` uses the default manager, so tombstoned nodes don't
        count against completion."""
        kids = self.children.all()
        if not kids.exists():
            return False
        new_done = not kids.filter(done=False).exists()
        if new_done != self.done:
            self.done = new_done
            self.save(update_fields=["done", "updated_at"])
            return True
        return False

    def propagate_done_upward(self):
        """Recompute ancestors from the immediate parent up. Stops early:
        if a level didn't change, no level above it can have changed."""
        node = self.parent
        while node is not None:
            if not node.refresh_done_from_children():
                break
            node = node.parent


class Metric(SyncModel):
    """Scoreboard row on a Journey — manual `current` in v1 (§6.8)."""

    journey = models.ForeignKey(Journey, on_delete=models.CASCADE, related_name="metrics")
    name = models.CharField(max_length=120)
    target = models.FloatField()
    current = models.FloatField(default=0)
    unit = models.CharField(max_length=40, blank=True)  # "problems", "chapters", …

    class Meta:
        ordering = ["id"]

    def __str__(self):
        return f"{self.name}: {self.current:g}/{self.target:g}"
