"""Enable the pgvector extension (plan.md Phase 0).

The extension is switched on from day one so Phase 2 can add an embedding
column to Note as a plain migration. The pgvector/pgvector:pg17 image ships
the extension; this just CREATEs it in our database.
"""

from django.db import migrations
from pgvector.django import VectorExtension


class Migration(migrations.Migration):
    dependencies = [
        ("core", "0001_initial"),
    ]

    operations = [VectorExtension()]
