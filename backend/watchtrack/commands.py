import click
import json
import sys

from .extensions import db
from .seed import seed_database


def register_commands(app):
    @app.cli.command("init-db")
    @click.option("--no-seed", is_flag=True, help="Demo verisini ekleme.")
    def init_db(no_seed):
        """Veritabanı tablolarını oluşturur ve demo verisini ekler."""
        db.create_all()
        seeded = False if no_seed else seed_database()
        click.echo("Veritabanı hazır." + (" Demo verisi eklendi." if seeded else ""))

    @app.cli.command("seed")
    def seed():
        """Boş veritabanına demo verisini ekler."""
        db.create_all()
        click.echo("Demo verisi eklendi." if seed_database() else "Veritabanında zaten kullanıcı var; değişiklik yapılmadı.")

    @app.cli.command("import-tvtime")
    @click.argument("archive_path", type=click.Path(exists=True, dir_okay=False, path_type=str))
    @click.option("--no-enrich", is_flag=True, help="TVMaze başlık/poster/bölüm zenginleştirmesini atla.")
    def import_tvtime(archive_path, no_enrich):
        """TV Time GDPR ZIP arşivini izleme kütüphanesine aktarır."""
        from .importers import import_tvtime_archive

        if hasattr(sys.stdout, "reconfigure"):
            sys.stdout.reconfigure(encoding="utf-8")

        def show_progress(current, total, title, matched):
            marker = "eşleşti" if matched else "yerel kayıt"
            click.echo(f"[{current}/{total}] {title} — {marker}")

        try:
            result = import_tvtime_archive(archive_path, enrich=not no_enrich, progress_callback=show_progress)
        except Exception as exc:
            db.session.rollback()
            raise click.ClickException(str(exc)) from exc
        click.echo("Aktarım tamamlandı:")
        click.echo(json.dumps(result, ensure_ascii=False, indent=2))
