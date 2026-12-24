"""showing reminders, and the default reminder setting"""

import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"


def upgrade() -> None:
    op.add_column("reminder", sa.Column("shown_at", sa.DateTime(timezone=True), nullable=True))
    op.execute("UPDATE reminder SET state = 'pending' WHERE state = 'shown'")
    op.drop_constraint(op.f("ck_reminder_state"), "reminder", type_="check")
    op.create_check_constraint(
        op.f("ck_reminder_state"), "reminder", "state in ('pending', 'snoozed', 'done')"
    )
    op.add_column(
        "settings",
        sa.Column("default_reminder_min", sa.Integer(), server_default="15", nullable=False),
    )


def downgrade() -> None:
    op.execute("DELETE FROM change WHERE entity_type = 'settings'")
    op.drop_column("settings", "default_reminder_min")
    op.drop_constraint(op.f("ck_reminder_state"), "reminder", type_="check")
    op.create_check_constraint(
        op.f("ck_reminder_state"), "reminder", "state in ('pending', 'shown', 'snoozed', 'done')"
    )
    op.drop_column("reminder", "shown_at")
