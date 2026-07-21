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

# ROADMAP §5 month-by-month schedule → waypoints with granular sub-waypoints
# (title, target_date, [children]) — a parent's `done` derives from children.
MILESTONES = [
    (
        "Month 1 — Foundations",
        "2026-08-02",
        [
            # thematic (undated) — the month's overall workload
            "DSA: arrays/hashing, two pointers, sliding window, stack, binary search (~30 problems, timed)",
            "DDIA ch. 1–5 read, with a note per chapter",
            "Go on-ramp: Tour of Go + Effective Go + ~15 Exercism exercises",
            "Weeks 1–2 (Jul 6–20): mark off what already happened",
            # day plan for the remaining month — Kaggle week (ROADMAP §4) +
            # the §6 weekly cadence. (title, date) = shows on that day's docket.
            ("Kaggle agents day 2 — tools & interop · 2 timed DSA (arrays/hashing)", "2026-07-21"),
            ("Kaggle agents day 3 — context engineering · DDIA ch. 2 + note", "2026-07-22"),
            ("Kaggle agents day 4 — quality & security · 2 timed DSA (two pointers)", "2026-07-23"),
            ("Kaggle agents day 5 — prototype→production + retro", "2026-07-24"),
            ("System design block: DDIA ch. 3 + note · Glomers Echo (Python)", "2026-07-25"),
            ("Behavioral 30 min · weekly review (in this journey)", "2026-07-26"),
            ("2 timed DSA (sliding window)", "2026-07-27"),
            ("DDIA ch. 4 + note", "2026-07-28"),
            ("2 timed DSA (stack)", "2026-07-29"),
            ("Glomers Echo in Go", "2026-07-30"),
            ("DSA re-solves + AI-assisted drill", "2026-07-31"),
            ("Glomers Unique IDs (Python) · DDIA ch. 5 + note", "2026-08-01"),
            ("Weekly review · binary search set · Month-1 wrap", "2026-08-02"),
        ],
    ),
    (
        "Month 2 — Replication month",
        "2026-08-30",
        [
            "DSA: linked lists, trees, tries, heaps (~30 problems)",
            "DDIA: replication + partitioning chapters, with notes",
            "Glomers 3a–3e (Broadcast) — Python; Go for 3d/3e efficiency targets",
            "Learn the 4-step design framework (Hello Interview)",
            "First 2 written designs (rate limiter, URL shortener)",
            "Story bank to 8 drafted STAR stories",
            "Resume + LinkedIn updated; referral list drafted",
        ],
    ),
    (
        "Month 3 — Transactions & consistency + START APPLYING",
        "2026-10-04",
        [
            "DSA: graphs (BFS/DFS/topo/union-find), backtracking (~25 problems)",
            "First timed coding mock",
            "DDIA: transactions, trouble with distributed systems, consistency & consensus",
            "Glomers 4 (G-counter) + 5 (Kafka-style log) — Python",
            "System design: 1 written + 1 timed-verbal per week",
            "Applications out to warm-up tier",
            "✅ 3-month checkpoint: minimum viable readiness",
        ],
    ),
    (
        "Month 4 — Interview simulation",
        "2026-11-01",
        [
            "DSA: DP, intervals, greedy (~25 problems); weekly timed sets",
            "DDIA: batch + stream processing (read efficiently)",
            "Glomers 6 (transactions); backfill Go versions",
            "Weekly design mocks; add AI-system design practice (RAG, semantic search, inference gateway)",
            "Weekly 45-min AI-assisted build drill",
            "FAANG applications + referrals out",
            "Behavioral mock #1",
        ],
    ),
    (
        "Month 5 — Sharpening",
        "2026-11-29",
        [
            "Re-solve every failed problem; company-tagged lists for live pipelines",
            "2 design mocks/week; deep-dive weak spots",
            "Read 3–4 public postmortems (AWS, Cloudflare, SRE book)",
            "Glomers: performance-tune 3e + 5c in Go",
            "All stories at 2–3 min spoken; behavioral mock #2",
            "Interview retros after every real round",
        ],
    ),
    (
        "Month 6 — Execution",
        "2027-01-03",
        [
            "Interview execution + spaced review — no new material",
            "Company-specific tuning per scheduled onsite",
            "Keep one Glomers/2brain thread alive for sanity",
        ],
    ),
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
                    user=user, interest=interest, title=title,
                    defaults={"kind": kind, "url": url},
                )
                if c:
                    self.stdout.write(f"  item: {title}")

        journey = Journey.objects.create(user=user, title=JOURNEY_TITLE, narrative=NARRATIVE)
        journey.interests.set(interests)

        for order, (title, date, children) in enumerate(MILESTONES, start=1):
            parent = Milestone.objects.create(
                user=user, journey=journey, title=title, order=order, target_date=date
            )
            for child_order, child in enumerate(children, start=1):
                title_c, date_c = child if isinstance(child, tuple) else (child, None)
                Milestone.objects.create(
                    user=user,
                    journey=journey,
                    parent=parent,
                    title=title_c,
                    order=child_order,
                    target_date=date_c,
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
