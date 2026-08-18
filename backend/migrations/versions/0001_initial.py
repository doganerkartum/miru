"""WatchTrack başlangıç şeması.

Revision ID: 0001_initial
Revises: None
"""
from alembic import op
import sqlalchemy as sa

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("users", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("username", sa.String(80), nullable=False), sa.Column("display_name", sa.String(120), nullable=False), sa.Column("created_at", sa.DateTime(timezone=True), nullable=False))
    op.create_index("ix_users_username", "users", ["username"], unique=True)
    op.create_table("media", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("source", sa.String(20), nullable=False), sa.Column("external_id", sa.String(60), nullable=False), sa.Column("media_type", sa.String(20), nullable=False), sa.Column("title", sa.String(300), nullable=False), sa.Column("original_title", sa.String(300)), sa.Column("overview", sa.Text()), sa.Column("poster_url", sa.String(700)), sa.Column("backdrop_url", sa.String(700)), sa.Column("release_date", sa.Date()), sa.Column("end_date", sa.Date()), sa.Column("runtime_minutes", sa.Integer()), sa.Column("episode_runtime", sa.Integer()), sa.Column("genres", sa.JSON(), nullable=False), sa.Column("external_status", sa.String(80)), sa.Column("vote_average", sa.Float()), sa.Column("total_seasons", sa.Integer(), nullable=False), sa.Column("total_episodes", sa.Integer(), nullable=False), sa.Column("created_at", sa.DateTime(timezone=True), nullable=False), sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False), sa.UniqueConstraint("source", "external_id", "media_type", name="uq_media_external"))
    op.create_index("ix_media_source", "media", ["source"]); op.create_index("ix_media_external_id", "media", ["external_id"]); op.create_index("ix_media_media_type", "media", ["media_type"]); op.create_index("ix_media_title", "media", ["title"])
    op.create_table("seasons", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("media_id", sa.Integer(), sa.ForeignKey("media.id", ondelete="CASCADE"), nullable=False), sa.Column("season_number", sa.Integer(), nullable=False), sa.Column("name", sa.String(220), nullable=False), sa.Column("overview", sa.Text()), sa.Column("air_date", sa.Date()), sa.Column("poster_url", sa.String(700)), sa.UniqueConstraint("media_id", "season_number", name="uq_media_season"))
    op.create_index("ix_seasons_media_id", "seasons", ["media_id"])
    op.create_table("episodes", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("season_id", sa.Integer(), sa.ForeignKey("seasons.id", ondelete="CASCADE"), nullable=False), sa.Column("external_id", sa.String(60)), sa.Column("episode_number", sa.Integer(), nullable=False), sa.Column("name", sa.String(300), nullable=False), sa.Column("overview", sa.Text()), sa.Column("air_date", sa.Date()), sa.Column("runtime_minutes", sa.Integer()), sa.Column("still_url", sa.String(700)), sa.UniqueConstraint("season_id", "episode_number", name="uq_season_episode"))
    op.create_index("ix_episodes_season_id", "episodes", ["season_id"]); op.create_index("ix_episodes_air_date", "episodes", ["air_date"])
    op.create_table("watch_entries", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False), sa.Column("media_id", sa.Integer(), sa.ForeignKey("media.id", ondelete="CASCADE"), nullable=False), sa.Column("status", sa.String(30), nullable=False), sa.Column("started_at", sa.Date()), sa.Column("completed_at", sa.Date()), sa.Column("watched_at", sa.Date()), sa.Column("rating", sa.Float()), sa.Column("review", sa.Text()), sa.Column("rewatch_count", sa.Integer(), nullable=False), sa.Column("created_at", sa.DateTime(timezone=True), nullable=False), sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False), sa.UniqueConstraint("user_id", "media_id", name="uq_user_media"))
    op.create_index("ix_watch_entries_user_id", "watch_entries", ["user_id"]); op.create_index("ix_watch_entries_media_id", "watch_entries", ["media_id"]); op.create_index("ix_watch_entries_status", "watch_entries", ["status"])
    op.create_table("episode_progress", sa.Column("id", sa.Integer(), primary_key=True), sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False), sa.Column("episode_id", sa.Integer(), sa.ForeignKey("episodes.id", ondelete="CASCADE"), nullable=False), sa.Column("watched", sa.Boolean(), nullable=False), sa.Column("watched_at", sa.DateTime(timezone=True)), sa.Column("rating", sa.Float()), sa.Column("note", sa.Text()), sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False), sa.UniqueConstraint("user_id", "episode_id", name="uq_user_episode"))
    op.create_index("ix_episode_progress_user_id", "episode_progress", ["user_id"]); op.create_index("ix_episode_progress_episode_id", "episode_progress", ["episode_id"])


def downgrade():
    op.drop_table("episode_progress")
    op.drop_table("watch_entries")
    op.drop_table("episodes")
    op.drop_table("seasons")
    op.drop_table("media")
    op.drop_table("users")

