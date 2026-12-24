"""events and working hours"""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"


def upgrade() -> None:
    op.create_table(
        "event",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(length=500), nullable=False),
        sa.Column("description", sa.String(), nullable=False),
        sa.Column("location", sa.String(length=200), nullable=False),
        sa.Column("start_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("end_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("deleted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint("end_at > start_at", name=op.f("ck_event_order")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_event")),
    )
    op.create_index(op.f("ix_event_start_at"), "event", ["start_at"], unique=False)
    op.create_index(op.f("ix_task_planned_date"), "task", ["planned_date"], unique=False)
    op.alter_column("change", "entity_type", type_=sa.String(length=10))
    op.add_column(
        "settings",
        sa.Column("working_days", sa.JSON(), server_default="[1,2,3,4,5,6,7]", nullable=False),
    )
    op.add_column(
        "settings", sa.Column("work_start", sa.Time(), server_default="09:00", nullable=False)
    )
    op.add_column(
        "settings", sa.Column("work_end", sa.Time(), server_default="21:00", nullable=False)
    )


def downgrade() -> None:
    op.drop_column("settings", "work_end")
    op.drop_column("settings", "work_start")
    op.drop_column("settings", "working_days")
    op.execute("DELETE FROM change WHERE entity_type = 'event'")
    op.alter_column("change", "entity_type", type_=sa.String(length=4))
    op.drop_index(op.f("ix_task_planned_date"), table_name="task")
    op.drop_index(op.f("ix_event_start_at"), table_name="event")
    op.drop_table("event")
