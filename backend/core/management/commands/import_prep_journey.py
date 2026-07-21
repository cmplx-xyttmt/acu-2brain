"""Importer (plan.md §8 stretch): seeds the real interview-prep journey.

The month → week → day → task tree comes from core/fixtures/prep_plan.json,
which scripts/extract_roadmap.mjs generates from roadmap.html's own data
arrays + scheduling algorithm — full parity with the original tracker
(individual problems, chapters, Glomers challenges, with dates and links).
Interests/metrics/exit-criteria remain hand-curated from ROADMAP/PROGRESS.

Idempotent: an existing journey with the same title is tombstoned (children
included — soft delete doesn't cascade) and rebuilt.

Usage: manage.py import_prep_journey [--username isaac] [--keep-existing]
"""

import json
from pathlib import Path

from django.contrib.auth.models import User
from django.core.management.base import BaseCommand, CommandError

from core.models import Interest, Item, Journey, Metric, Milestone, Note

FIXTURE = Path(__file__).resolve().parents[2] / "fixtures" / "prep_plan.json"

JOURNEY_TITLE = "Interview-ready by Jan 2027"
NARRATIVE = (
    "Interview-ready for senior (L5/E5) backend roles at FAANG-tier and strong "
    "non-FAANG companies. Plan shifted +4 weeks from the original: Month 1 starts "
    "Aug 3, 2026; minimum viable readiness ~Nov 1, 2026; full readiness ~Jan 31, "
    "2027; applications start ~Oct 2026. Source: dist-sys-interview-prep/ROADMAP.md."
)

# track → (color, items[(title, kind, url)])
INTERESTS = {
    "Coding / DSA": (
        "#2E8659",
        [
            ("NeetCode 150", "resource", "https://neetcode.io/practice"),
            ("Timed practice log", "project", ""),
        ],
    ),
    "System design": (
        "#4CA58C",
        [
            ("DDIA (2nd edition)", "book", "https://dataintensive.net/"),
            ("Hello Interview", "resource", "https://www.hellointerview.com/"),
            ("Weekly design write-ups", "project", ""),
        ],
    ),
    "Distributed systems": (
        "#20603E",
        [
            ("Gossip Glomers", "project", "https://fly.io/dist-sys/"),
            ("Go on-ramp", "resource", "https://go.dev/tour/"),
            (
                "Concurrency in Go",
                "book",
                "https://www.oreilly.com/library/view/concurrency-in-go/9781491941294/",
            ),
        ],
    ),
    "Behavioral": ("#E4882E", [("STAR story bank", "project", "")]),
    "Applications & logistics": ("#D96E43", [("Application pipeline", "project", "")]),
}

# PROGRESS.md scoreboard → metrics (currents are the repo's real values: 0)
METRICS = [
    ("DSA problems solved (timed)", 130, "problems"),
    ("DDIA chapters done (with note)", 12, "chapters"),
    ("Written system designs", 10, "designs"),
    ("Design mocks (verbal, timed)", 6, "mocks"),
    ("Gossip Glomers — Python", 6, "challenges"),
    ("Gossip Glomers — Go", 4, "challenges"),
    ("STAR stories drilled", 8, "stories"),
    ("Kaggle agents course", 5, "days"),
    ("Explorations published", 3, "posts"),
    ("Applications out", 15, "apps"),
]

EXIT_CRITERIA = """Definition of "interview-ready" (exit criteria, from ROADMAP §9):
- 130+ NeetCode problems; mediums ≤25 min at ~80% hit rate
- 10+ written designs; 6+ timed verbal/mock designs with feedback
- DDIA finished with notes; replication/partitioning/transactions/consensus without notes
- Glomers 1–6 in Python; 1–3 + one of {4,5,6} in Go
- 8 STAR stories drilled to 2–3 min spoken
- 2+ behavioral, 4+ design, 2+ coding mocks done
- comfortable in raw AND AI-assisted coding modes
- 3+ interactive explorations published
- pipeline live with 15+ companies"""


class Command(BaseCommand):
    help = "Seed the real interview-prep journey (interests, items, milestones, metrics)."

    def add_arguments(self, parser):
        parser.add_argument("--username", default="isaac")
        parser.add_argument("--keep-existing", action="store_true")

    def handle(self, *args, **opts):
        try:
            user = User.objects.get(username=opts["username"])
        except User.DoesNotExist as e:
            raise CommandError(f"no user {opts['username']!r}") from e

        existing = Journey.objects.filter(user=user, title=JOURNEY_TITLE).first()
        if existing:
            if opts["keep_existing"]:
                raise CommandError("journey already exists (--keep-existing set); aborting")
            # soft-delete doesn't cascade (unlike hard delete) — tombstone the
            # children explicitly or they linger as live rows on a ghost parent
            existing.milestones.all().delete()
            existing.metrics.all().delete()
            existing.notes.all().delete()
            existing.delete()
            self.stdout.write(f"tombstoned existing journey #{existing.id} + children")

        interests = []
        for name, (color, items) in INTERESTS.items():
            interest, created = Interest.objects.get_or_create(
                user=user, name=name, defaults={"color": color}
            )
            interests.append(interest)
            self.stdout.write(f"interest: {name} ({'created' if created else 'existing'})")
            for title, kind, url in items:
                _, c = Item.objects.get_or_create(
                    user=user,
                    interest=interest,
                    title=title,
                    defaults={"kind": kind, "url": url},
                )
                if c:
                    self.stdout.write(f"  item: {title}")

        journey = Journey.objects.create(user=user, title=JOURNEY_TITLE, narrative=NARRATIVE)
        journey.interests.set(interests)

        plan = json.loads(FIXTURE.read_text())
        n_nodes = 0

        def mk(title, order, parent=None, date=None, url=""):
            nonlocal n_nodes
            n_nodes += 1
            return Milestone.objects.create(
                user=user,
                journey=journey,
                title=title,
                order=order,
                parent=parent,
                target_date=date,
                url=url,
            )

        for morder, month in enumerate(plan["months"], start=1):
            mnode = mk(month["title"], morder, date=month["end"])
            for worder, week in enumerate(month["weeks"], start=1):
                wnode = mk(week["title"], worder, parent=mnode, date=week["date"])
                for dorder, day in enumerate(week["days"], start=1):
                    dnode = mk(day["title"], dorder, parent=wnode, date=day["date"])
                    for torder, task in enumerate(day["tasks"], start=1):
                        mk(
                            task["title"],
                            torder,
                            parent=dnode,
                            date=day["date"],
                            url=task.get("url", ""),
                        )
            for torder, t in enumerate(month["thematic"], start=100):
                mk(t["title"], torder, parent=mnode)
        self.stdout.write(f"milestone tree: {n_nodes} nodes")
        for name, target, unit in METRICS:
            Metric.objects.create(user=user, journey=journey, name=name, target=target, unit=unit)
        Note.objects.create(
            user=user,
            journey=journey,
            title="Exit criteria",
            body=EXIT_CRITERIA,
        )

        self.stdout.write(
            self.style.SUCCESS(
                f"journey #{journey.id}: {n_nodes} tree nodes, "
                f"{len(METRICS)} metrics, {len(interests)} interests spanned"
            )
        )
