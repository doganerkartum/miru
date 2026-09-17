import os
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, jsonify
from flask_cors import CORS

from .extensions import db, migrate


def create_app(test_config=None):
    base_dir = Path(__file__).resolve().parent.parent
    load_dotenv(base_dir / ".env")

    app = Flask(__name__, instance_relative_config=True)
    database_url = os.getenv("DATABASE_URL", "sqlite:///watchtrack.sqlite3")
    if database_url.startswith("postgres://"):
        database_url = database_url.replace("postgres://", "postgresql+psycopg://", 1)
    elif database_url.startswith("postgresql://") and "+psycopg" not in database_url:
        database_url = database_url.replace("postgresql://", "postgresql+psycopg://", 1)

    app.config.from_mapping(
        SECRET_KEY=os.getenv("SECRET_KEY", "local-development-key"),
        SQLALCHEMY_DATABASE_URI=database_url,
        SQLALCHEMY_TRACK_MODIFICATIONS=False,
        TMDB_API_KEY=os.getenv("TMDB_API_KEY", ""),
        TMDB_LANGUAGE=os.getenv("TMDB_LANGUAGE", "tr-TR"),
        FRONTEND_ORIGIN=os.getenv("FRONTEND_ORIGIN", "http://localhost:5173"),
        JSON_SORT_KEYS=False,
    )
    if test_config:
        app.config.update(test_config)

    Path(app.instance_path).mkdir(parents=True, exist_ok=True)
    db.init_app(app)
    migrate.init_app(app, db)
    from .services.live_catalog import init_live_catalog
    init_live_catalog(app)
    CORS(app, resources={r"/api/*": {"origins": app.config["FRONTEND_ORIGIN"]}})

    from .api import api_bp
    from .commands import register_commands

    app.register_blueprint(api_bp, url_prefix="/api")
    register_commands(app)

    @app.errorhandler(404)
    def not_found(_error):
        return jsonify({"error": "Kaynak bulunamadı."}), 404

    @app.errorhandler(500)
    def server_error(error):
        db.session.rollback()
        app.logger.exception(error)
        return jsonify({"error": "Beklenmeyen bir sunucu hatası oluştu."}), 500

    return app
