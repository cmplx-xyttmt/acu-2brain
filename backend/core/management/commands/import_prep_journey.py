"""One-off importer (plan.md §8 stretch): seeds the real interview-prep
journey from ../dist-sys-interview-prep's ROADMAP.md + PROGRESS.md.

Hand-curated structure rather than a markdown parser — this is a one-off,
and the repo's prose doesn't follow a machine-readable format. Idempotent:
an existing journey with the same title is tombstoned and rebuilt (pass
--keep-existing to abort instead).

Usage: manage.py import_prep_journey [--username isaac] [--keep-existing]
"""

from django.contrib.auth.models import User
from django.core.management.base import BaseCommand, CommandError

from core.models import Interest, Item, Journey, Metric, Milestone, Note

JOURNEY_TITLE = "Interview-ready by Jan 2027"
NARRATIVE = (
    "Interview-ready for senior (L5/E5) backend roles at FAANG-tier and strong "
    "non-FAANG companies. Minimum viable readiness ~Oct 6, 2026; full readiness "
    "~Jan 6, 2027; applications start ~Sept 2026. Source: dist-sys-interview-prep/ROADMAP.md."
)

# track → (color, items[(title, kind)])
INTERESTS = {
    "Coding / DSA": (
        "#2E8659",
        [("NeetCode 150", "resource"), ("Timed practice log", "project")],
    ),
    "System design": (
        "#4CA58C",
        [
            ("DDIA (2nd edition)", "book"),
            ("Hello Interview", "resource"),
            ("Weekly design write-ups", "project"),
        ],
    ),
    "Distributed systems": (
        "#20603E",
        [
            ("Gossip Glomers", "project"),
            ("Go on-ramp", "resource"),
            ("Concurrency in Go", "book"),
        ],
    ),
    "Behavioral": ("#E4882E", [("STAR story bank", "project")]),
    "Applications & logistics": ("#D96E43", [("Application pipeline", "project")]),
}

# ROADMAP §5 month-by-month schedule → milestones (target = month end)
MILESTONES = [
    ("Month 1 — Foundations (DSA basics, DDIA 1–5, Go on-ramp, Glomers 1–2)", "2026-08-02"),
    ("Month 2 — Replication month (Broadcast 3a–e, design framework, story bank)", "2026-08-30"),
    ("Month 3 — Transactions & consistency + START APPLYING (✅ minimum viable readiness)", "2026-10-04"),
    ("Month 4 — Interview simulation (mocks, AI-system design, FAANG applications)", "2026-11-01"),
    ("Month 5 — Sharpening (re-solves, 2 mocks/week, live interviews)", "2026-11-29"),
    ("Month 6 — Execution (interviews + targeted patching only)", "2027-01-03"),
]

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
            existing.delete()  # tombstone (children stay linked to the ghost, recoverable)
            self.stdout.write(f"tombstoned existing journey #{existing.id}")

        interests = []
        for name, (color, items) in INTERESTS.items():
            interest, created = Interest.objects.get_or_create(
                user=user, name=name, defaults={"color": color}
            )
            interests.append(interest)
            self.stdout.write(f"interest: {name} ({'created' if created else 'existing'})")
            for title, kind in items:
                _, c = Item.objects.get_or_create(
                    user=user, interest=interest, title=title, defaults={"kind": kind}
                )
                if c:
                    self.stdout.write(f"  item: {title}")

        journey = Journey.objects.create(user=user, title=JOURNEY_TITLE, narrative=NARRATIVE)
        journey.interests.set(interests)

        for order, (title, date) in enumerate(MILESTONES, start=1):
            Milestone.objects.create(
                user=user, journey=journey, title=title, order=order, target_date=date
            )
        for name, target, unit in METRICS:
            Metric.objects.create(
                user=user, journey=journey, name=name, target=target, unit=unit
            )
        Note.objects.create(
            user=user,
            journey=journey,
            title="Exit criteria",
            body=EXIT_CRITERIA,
        )

        self.stdout.write(
            self.style.SUCCESS(
                f"journey #{journey.id}: {len(MILESTONES)} milestones, "
                f"{len(METRICS)} metrics, {len(interests)} interests spanned"
            )
        )
