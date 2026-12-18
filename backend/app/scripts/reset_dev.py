"""
Reset local development database + local file storage, then seed demo accounts.

Safeguards:
- Only runs when ENV=development and STORAGE_BACKEND=local.
- Refuses to run if DATABASE_URL points to Amazon RDS.
- Never runs automatically during app startup or deployment.
"""
from pathlib import Path
import shutil

from app.core.config import get_settings
from app.scripts.reset_db import assert_safe_dev_environment, reset_database
from app.scripts.seed_demo import seed_demo_accounts


def reset_local_storage() -> None:
    assert_safe_dev_environment()
    settings = get_settings()
    if settings.STORAGE_BACKEND != "local":
        raise RuntimeError("Refusing to reset storage: STORAGE_BACKEND must be 'local'.")

    upload_dir = Path(settings.LOCAL_UPLOAD_DIR).resolve()
    private_dir = (upload_dir.parent / "private_uploads").resolve()

    for target_dir in (upload_dir, private_dir):
        if target_dir.exists():
            shutil.rmtree(target_dir)
        target_dir.mkdir(parents=True, exist_ok=True)
    (upload_dir / "wishlists").mkdir(parents=True, exist_ok=True)
    (private_dir / "memories").mkdir(parents=True, exist_ok=True)
    print(f"Cleared local storage directories: {upload_dir} and {private_dir}")


def reset_dev_environment() -> None:
    reset_local_storage()
    reset_database(reseed_admins=False)
    seed_demo_accounts()


if __name__ == "__main__":
    reset_dev_environment()
