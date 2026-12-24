from datetime import date, datetime, time
from uuid import UUID

from sqlalchemy import JSON, CheckConstraint, DateTime, ForeignKey, Index, String, func, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base

Timestamp = DateTime(timezone=True)


class TaskList(Base):
    __tablename__ = "list"
    __table_args__ = (
        Index("uq_list_inbox", "is_inbox", unique=True, postgresql_where=text("is_inbox")),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    is_inbox: Mapped[bool] = mapped_column(default=False)
    position: Mapped[int] = mapped_column(default=0)
    created_at: Mapped[datetime] = mapped_column(Timestamp, server_default=func.now())
    deleted_at: Mapped[datetime | None] = mapped_column(Timestamp)


class Task(Base):
    __tablename__ = "task"
    __table_args__ = (
        CheckConstraint("status in ('todo', 'done')", name="status"),
        CheckConstraint("priority in ('none', 'low', 'medium', 'high')", name="priority"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    list_id: Mapped[int] = mapped_column(ForeignKey("list.id"), index=True)
    parent_id: Mapped[int | None] = mapped_column(ForeignKey("task.id"), index=True)
    title: Mapped[str] = mapped_column(String(500))
    description: Mapped[str] = mapped_column(default="")
    status: Mapped[str] = mapped_column(String(4), default="todo")
    priority: Mapped[str] = mapped_column(String(6), default="none")
    due_date: Mapped[date | None]
    due_time: Mapped[time | None]
    planned_date: Mapped[date | None] = mapped_column(index=True)
    start_time: Mapped[time | None]
    duration_min: Mapped[int | None]
    completed_at: Mapped[datetime | None] = mapped_column(Timestamp)
    deleted_at: Mapped[datetime | None] = mapped_column(Timestamp)
    created_at: Mapped[datetime] = mapped_column(Timestamp, server_default=func.now())


class Event(Base):
    __tablename__ = "event"
    __table_args__ = (CheckConstraint("end_at > start_at", name="order"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(500))
    description: Mapped[str] = mapped_column(default="")
    location: Mapped[str] = mapped_column(String(200), default="")
    start_at: Mapped[datetime] = mapped_column(Timestamp, index=True)
    end_at: Mapped[datetime] = mapped_column(Timestamp)
    deleted_at: Mapped[datetime | None] = mapped_column(Timestamp)
    created_at: Mapped[datetime] = mapped_column(Timestamp, server_default=func.now())


class Reminder(Base):
    """`shown_at` is when it last popped up. It is not in the change log."""

    __tablename__ = "reminder"
    __table_args__ = (
        CheckConstraint("state in ('pending', 'snoozed', 'done')", name="state"),
        CheckConstraint("task_id is null or event_id is null", name="one_target"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    task_id: Mapped[int | None] = mapped_column(ForeignKey("task.id"), index=True)
    event_id: Mapped[int | None] = mapped_column(ForeignKey("event.id"), index=True)
    title: Mapped[str] = mapped_column(String(500))
    remind_at: Mapped[datetime] = mapped_column(Timestamp, index=True)
    state: Mapped[str] = mapped_column(String(7), default="pending")
    shown_at: Mapped[datetime | None] = mapped_column(Timestamp)
    deleted_at: Mapped[datetime | None] = mapped_column(Timestamp)
    created_at: Mapped[datetime] = mapped_column(Timestamp, server_default=func.now())


class Conversation(Base):
    """A chat. Its messages are kept by the LangGraph checkpointer, under the same id."""

    __tablename__ = "conversation"

    id: Mapped[UUID] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(80))
    created_at: Mapped[datetime] = mapped_column(Timestamp, server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(Timestamp)


class Plan(Base):
    """A proposed plan, kept until its day is over so that what was reviewed is what is applied."""

    __tablename__ = "plan"

    id: Mapped[int] = mapped_column(primary_key=True)
    day: Mapped[date]
    payload: Mapped[dict] = mapped_column(JSON)


class ChangeSet(Base):
    __tablename__ = "change_set"

    id: Mapped[int] = mapped_column(primary_key=True)
    actor: Mapped[str] = mapped_column(String(4))
    summary: Mapped[str]
    created_at: Mapped[datetime] = mapped_column(Timestamp, server_default=func.now())
    undone_at: Mapped[datetime | None] = mapped_column(Timestamp)

    changes: Mapped[list["Change"]] = relationship(order_by="Change.id")


class Change(Base):
    __tablename__ = "change"

    id: Mapped[int] = mapped_column(primary_key=True)
    change_set_id: Mapped[int] = mapped_column(ForeignKey("change_set.id"), index=True)
    entity_type: Mapped[str] = mapped_column(String(10))  # "task", "settings" and so on
    entity_id: Mapped[int]
    before: Mapped[dict | None] = mapped_column(JSON(none_as_null=True))
    after: Mapped[dict] = mapped_column(JSON)


class UserSettings(Base):
    """One row."""

    __tablename__ = "settings"

    id: Mapped[int] = mapped_column(primary_key=True)
    timezone: Mapped[str] = mapped_column(default="Asia/Kolkata")
    working_days: Mapped[list[int]] = mapped_column(JSON)  # ISO weekdays, Monday is 1
    work_start: Mapped[time]
    work_end: Mapped[time]
    default_reminder_min: Mapped[int] = mapped_column(default=15)
    ask_every_change: Mapped[bool] = mapped_column(default=False)
