"""Retain signed-out session digests until token expiry."""
from alembic import op
import sqlalchemy as sa

revision = "0004_revoked_sessions"
down_revision = "0003_mobile_sync"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Legacy adoption creates current metadata before upgrading from its historical revision.
    if not sa.inspect(op.get_bind()).has_table("revoked_sessions"):
        op.create_table("revoked_sessions",
                        sa.Column("token_digest", sa.String(64), primary_key=True),
                        sa.Column("expires_at", sa.BigInteger(), nullable=False))
        op.create_index("ix_revoked_sessions_expires_at", "revoked_sessions", ["expires_at"])


def downgrade() -> None:
    op.drop_table("revoked_sessions")
