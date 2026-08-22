from datetime import datetime, timezone

from .extensions import db


def utcnow():
    return datetime.now(timezone.utc)


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(80), unique=True, nullable=False, index=True)
    display_name = db.Column(db.String(120), nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)

    watch_entries = db.relationship("WatchEntry", back_populates="user", cascade="all, delete-orphan")
    episode_progress = db.relationship("EpisodeProgress", back_populates="user", cascade="all, delete-orphan")


class Media(db.Model):
    __tablename__ = "media"
    __table_args__ = (
        db.UniqueConstraint("source", "external_id", "media_type", name="uq_media_external"),
    )

    id = db.Column(db.Integer, primary_key=True)
    source = db.Column(db.String(20), nullable=False, index=True)
    external_id = db.Column(db.String(60), nullable=False, index=True)
    media_type = db.Column(db.String(20), nullable=False, index=True)
    title = db.Column(db.String(300), nullable=False, index=True)
    original_title = db.Column(db.String(300))
    overview = db.Column(db.Text)
    poster_url = db.Column(db.String(700))
    backdrop_url = db.Column(db.String(700))
    release_date = db.Column(db.Date)
    end_date = db.Column(db.Date)
    runtime_minutes = db.Column(db.Integer)
    episode_runtime = db.Column(db.Integer)
    genres = db.Column(db.JSON, nullable=False, default=list)
    external_status = db.Column(db.String(80))
    vote_average = db.Column(db.Float)
    total_seasons = db.Column(db.Integer, nullable=False, default=0)
    total_episodes = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    seasons = db.relationship(
        "Season", back_populates="media", cascade="all, delete-orphan", order_by="Season.season_number"
    )
    watch_entries = db.relationship("WatchEntry", back_populates="media", cascade="all, delete-orphan")


class Season(db.Model):
    __tablename__ = "seasons"
    __table_args__ = (db.UniqueConstraint("media_id", "season_number", name="uq_media_season"),)

    id = db.Column(db.Integer, primary_key=True)
    media_id = db.Column(db.Integer, db.ForeignKey("media.id", ondelete="CASCADE"), nullable=False, index=True)
    season_number = db.Column(db.Integer, nullable=False)
    name = db.Column(db.String(220), nullable=False)
    overview = db.Column(db.Text)
    air_date = db.Column(db.Date)
    poster_url = db.Column(db.String(700))

    media = db.relationship("Media", back_populates="seasons")
    episodes = db.relationship(
        "Episode", back_populates="season", cascade="all, delete-orphan", order_by="Episode.episode_number"
    )


class Episode(db.Model):
    __tablename__ = "episodes"
    __table_args__ = (db.UniqueConstraint("season_id", "episode_number", name="uq_season_episode"),)

    id = db.Column(db.Integer, primary_key=True)
    season_id = db.Column(db.Integer, db.ForeignKey("seasons.id", ondelete="CASCADE"), nullable=False, index=True)
    external_id = db.Column(db.String(60))
    episode_number = db.Column(db.Integer, nullable=False)
    name = db.Column(db.String(300), nullable=False)
    overview = db.Column(db.Text)
    air_date = db.Column(db.Date, index=True)
    runtime_minutes = db.Column(db.Integer)
    still_url = db.Column(db.String(700))

    season = db.relationship("Season", back_populates="episodes")
    progress = db.relationship("EpisodeProgress", back_populates="episode", cascade="all, delete-orphan")


class WatchEntry(db.Model):
    __tablename__ = "watch_entries"
    __table_args__ = (
        db.UniqueConstraint("user_id", "media_id", name="uq_user_media"),
        db.Index("ix_watch_entries_user_favorite", "user_id", "is_favorite"),
    )

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    media_id = db.Column(db.Integer, db.ForeignKey("media.id", ondelete="CASCADE"), nullable=False, index=True)
    status = db.Column(db.String(30), nullable=False, default="watchlist", index=True)
    is_favorite = db.Column(db.Boolean, nullable=False, default=False)
    started_at = db.Column(db.Date)
    completed_at = db.Column(db.Date)
    watched_at = db.Column(db.Date)
    rating = db.Column(db.Float)
    review = db.Column(db.Text)
    rewatch_count = db.Column(db.Integer, nullable=False, default=0)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    user = db.relationship("User", back_populates="watch_entries")
    media = db.relationship("Media", back_populates="watch_entries")


class EpisodeProgress(db.Model):
    __tablename__ = "episode_progress"
    __table_args__ = (db.UniqueConstraint("user_id", "episode_id", name="uq_user_episode"),)

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    episode_id = db.Column(db.Integer, db.ForeignKey("episodes.id", ondelete="CASCADE"), nullable=False, index=True)
    watched = db.Column(db.Boolean, nullable=False, default=False)
    watched_at = db.Column(db.DateTime(timezone=True))
    rating = db.Column(db.Float)
    note = db.Column(db.Text)
    updated_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    user = db.relationship("User", back_populates="episode_progress")
    episode = db.relationship("Episode", back_populates="progress")
