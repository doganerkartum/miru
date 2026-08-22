"""İzleme kayıtlarına favori işareti ekle.

Revision ID: 0002_watch_entry_favorites
Revises: 0001_initial
"""

from alembic import op
import sqlalchemy as sa


revision = "0002_watch_entry_favorites"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column(
        "watch_entries",
        sa.Column("is_favorite", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.create_index(
        "ix_watch_entries_user_favorite",
        "watch_entries",
        ["user_id", "is_favorite"],
        unique=False,
    )


def downgrade():
    op.drop_index("ix_watch_entries_user_favorite", table_name="watch_entries")
    op.drop_column("watch_entries", "is_favorite")
