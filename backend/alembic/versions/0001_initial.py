"""Initial schema: all EasyBillz tables.
Uses metadata.create_all for the initial revision (documented shortcut);
future revisions should use explicit op.* operations / autogenerate.
Revision ID: 0001_initial
"""
from alembic import op
import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
from app.db.session import Base
from app import models  # noqa

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    Base.metadata.create_all(bind=op.get_bind())


def downgrade():
    Base.metadata.drop_all(bind=op.get_bind())
