"""Service layer — business logic kept out of views/serializers
(system-design.md §3: the portability seam)."""

from __future__ import annotations

from collections import defaultdict

from django.utils import timezone

from .models import Attachment, Interest, Item, Journey, Metric, Milestone, Note, Tag


def journey_to_markdown(journey: Journey) -> str:
    """Render a journey as standalone markdown — a checkbox tree plus
    scoreboard and reviews. Made for pasting into an AI agent (or a repo)
    as a complete, self-describing snapshot."""
    lines: list[str] = []
    add = lines.append

    add(f"# {journey.title}")
    add("")
    add(f"- **Status:** {journey.get_status_display()}")
    interests = ", ".join(i.name for i in journey.interests.all())
    if interests:
        add(f"- **Spans interests:** {interests}")
    add(f"- **Exported:** {journey.updated_at:%Y-%m-%d} (from 2brain)")
    if journey.narrative:
        add("")
        add(journey.narrative)

    # ---- the path (checkbox tree, any depth) ----
    milestones = list(journey.milestones.all())  # default manager: live rows only
    by_parent: dict[int | None, list] = defaultdict(list)
    for m in milestones:
        by_parent[m.parent_id].append(m)

    def walk(parent_id: int | None, depth: int) -> None:
        for m in sorted(by_parent[parent_id], key=lambda x: (x.order, x.id)):
            box = "x" if m.done else " "
            date = f" `{m.target_date}`" if m.target_date else ""
            url = f" ({m.url})" if m.url else ""
            replans = (
                f" _(re-planned ×{len(m.rebaseline_history)})_" if m.rebaseline_history else ""
            )
            add(f"{'  ' * depth}- [{box}] {m.title}{date}{url}{replans}")
            walk(m.id, depth + 1)

    if milestones:
        add("")
        add("## The path")
        add("")
        walk(None, 0)

    # ---- scoreboard ----
    metrics = list(journey.metrics.all())
    if metrics:
        add("")
        add("## Scoreboard")
        add("")
        add("| Metric | Current | Target | Unit |")
        add("|---|---|---|---|")
        for mt in metrics:
            add(f"| {mt.name} | {mt.current:g} | {mt.target:g} | {mt.unit} |")

    # ---- reviews & linked notes ----
    notes = list(journey.notes.all())
    if notes:
        add("")
        add("## Reviews & notes")
        for n in notes:
            add("")
            title = f"**{n.title}** — " if n.title else ""
            add(f"### {n.created_at:%Y-%m-%d}")
            add(f"{title}{n.body}")

    add("")
    return "\n".join(lines)


def export_all(user) -> dict:
    """Full data export (design principle #4: my data must be walkable).
    Includes tombstones (deleted_at set) and an attachments manifest, so
    the dump is a true backup, not just the live view."""

    def rows(model, *fields):
        return list(
            model.all_objects.filter(user=user).values(
                "id", *fields, "created_at", "updated_at", "deleted_at"
            )
        )

    return {
        "exported_at": timezone.now().isoformat(),
        "user": user.username,
        "interests": rows(Interest, "name", "description", "color"),
        "items": rows(Item, "interest_id", "title", "kind", "description", "url"),
        "tags": rows(Tag, "name"),
        "notes": [
            {
                **n,
                "tags": list(Note.all_objects.get(id=n["id"]).tags.values_list("name", flat=True)),
            }
            for n in rows(Note, "item_id", "journey_id", "milestone_id", "title", "body")
        ],
        "attachments": rows(Attachment, "note_id", "file", "original_name"),
        "journeys": [
            {
                **j,
                "interests": list(
                    Journey.all_objects.get(id=j["id"]).interests.values_list("name", flat=True)
                ),
            }
            for j in rows(Journey, "title", "narrative", "status")
        ],
        "milestones": rows(
            Milestone,
            "journey_id",
            "parent_id",
            "title",
            "url",
            "order",
            "target_date",
            "done",
            "rebaseline_history",
        ),
        "metrics": rows(Metric, "journey_id", "name", "target", "current", "unit"),
    }
