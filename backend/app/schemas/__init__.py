from datetime import date, datetime, time
from typing import Annotated, Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    NaiveDatetime,
    StringConstraints,
    field_validator,
)

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=500)]
ListName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Location = Annotated[str, StringConstraints(strip_whitespace=True, max_length=200)]
Priority = Literal["none", "low", "medium", "high"]
Status = Literal["todo", "done"]
Duration = Annotated[int, Field(ge=1, le=1440)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class ListIn(Input):
    name: ListName


class TaskIn(Input):
    title: Title
    list_id: int | None = None
    parent_id: int | None = None
    description: str = ""
    priority: Priority = "none"
    due_date: date | None = None
    due_time: time | None = None
    planned_date: date | None = None
    start_time: time | None = None
    duration_min: Duration | None = None


class TaskPatch(Input):
    """Only the fields that are sent are changed. Sending null clears an optional field."""

    title: Title | None = None
    list_id: int | None = None
    description: str | None = None
    priority: Priority | None = None
    status: Status | None = None
    due_date: date | None = None
    due_time: time | None = None
    planned_date: date | None = None
    start_time: time | None = None
    duration_min: Duration | None = None
    complete_subtasks: bool | None = None

    @field_validator("title", "list_id", "description", "priority", "status")
    @classmethod
    def not_null(cls, value):
        if value is None:
            raise ValueError("cannot be empty")
        return value


class EventIn(Input):
    """Times are wall-clock times in the user's timezone, like those of tasks."""

    title: Title
    description: str = ""
    location: Location = ""
    start_at: NaiveDatetime
    end_at: NaiveDatetime
    remind: bool = False  # at the default time before it starts


class EventPatch(Input):
    title: Title | None = None
    description: str | None = None
    location: Location | None = None
    start_at: NaiveDatetime | None = None
    end_at: NaiveDatetime | None = None

    @field_validator("*")
    @classmethod
    def not_null(cls, value):
        if value is None:
            raise ValueError("cannot be empty")
        return value


class ConflictOut(BaseModel):
    title: str
    minutes: int


class Written(BaseModel):
    """The result of a write. `change_set_id` is what Undo needs."""

    id: int
    change_set_id: int | None
    conflicts: list[ConflictOut] = []


class ListOut(BaseModel):
    id: int
    name: str
    is_inbox: bool
    open_count: int
    total_count: int


class TaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    list_id: int
    parent_id: int | None
    title: str
    description: str
    status: Status
    priority: Priority
    due_date: date | None
    due_time: time | None
    planned_date: date | None
    start_time: time | None
    duration_min: int | None
    completed_at: datetime | None
    overdue: bool = False
    parent_title: str | None = None
    subtasks_done: int = 0
    subtasks_total: int = 0


class TaskDetail(TaskOut):
    subtasks: list[TaskOut]


class EventOut(BaseModel):
    id: int
    title: str
    description: str
    location: str
    start_at: NaiveDatetime
    end_at: NaiveDatetime


class CalendarOut(BaseModel):
    events: list[EventOut]
    tasks: list[TaskOut]


class SlotOut(BaseModel):
    start: NaiveDatetime
    end: NaiveDatetime


class FieldChange(BaseModel):
    field: str
    before: str | int | None
    after: str | int | None


class ActivityItem(BaseModel):
    entity_type: Literal["list", "task", "event", "reminder", "settings"]
    entity_id: int
    label: str
    fields: list[FieldChange]


class ActivityEntry(BaseModel):
    id: int
    actor: Literal["user", "ai"]
    summary: str
    created_at: datetime
    undone_at: datetime | None
    items: list[ActivityItem]


class UndoIn(Input):
    force: bool = False


class Meta(BaseModel):
    timezone: str
    today: date
    counts: dict[str, int]
    working_days: list[int]
    work_start: time
    work_end: time


class ReminderIn(Input):
    """For one task or one event. Without a time it is set for the default time."""

    task_id: int | None = None
    event_id: int | None = None
    remind_at: NaiveDatetime | None = None


class SnoozeIn(Input):
    until: Literal["10min", "1hour", "tomorrow"]


class FinishIn(Input):
    complete_subtasks: bool | None = None


class ShownIn(Input):
    ids: list[int]


class ReminderOut(BaseModel):
    id: int
    task_id: int | None
    event_id: int | None
    title: str
    list_name: str | None
    starts_at: NaiveDatetime | None  # of an event
    remind_at: NaiveDatetime
    snoozed: bool
    due: bool
    new: bool  # due, and it has not popped up yet


class SettingsOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    working_days: list[int]
    work_start: time
    work_end: time
    default_reminder_min: int
    ask_every_change: bool


class SettingsPatch(Input):
    working_days: Annotated[list[Annotated[int, Field(ge=1, le=7)]], Field(min_length=1)] | None = (
        None
    )
    work_start: time | None = None
    work_end: time | None = None
    default_reminder_min: Annotated[int, Field(ge=0, le=1440)] | None = None
    ask_every_change: bool | None = None

    @field_validator("*")
    @classmethod
    def not_null(cls, value):
        if value is None:
            raise ValueError("cannot be empty")
        return sorted(set(value)) if isinstance(value, list) else value


class ConversationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    title: str
    updated_at: datetime


class PlanIn(Input):
    """Empty: plan the day. With a task: give it more minutes, or move it to tomorrow."""

    task_id: int | None = None
    more_minutes: Annotated[int, Field(ge=5, le=480)] | None = None
    tomorrow: bool = False


class PlanApply(Input):
    tomorrow: list[int] = []


class Placement(BaseModel):
    planned_date: date | None
    start_time: time | None
    duration_min: int | None


class PlanMove(BaseModel):
    task_id: int
    title: str
    change: Literal["placed", "moved", "extended", "postponed"]
    before: Placement
    after: Placement
    before_slot: SlotOut | None = None
    after_slot: SlotOut | None = None
    due_date: date | None
    due_time: time | None
    late: bool  # would end after its deadline
    overlaps: list[str] = []  # what it already overlapped, which the user had accepted


class PlanLeft(BaseModel):
    """A task that does not fit today."""

    task_id: int
    title: str
    before: Placement
    after: Placement
    tomorrow: Placement
    due_date: date | None
    due_time: time | None
    late: bool
    late_tomorrow: bool


class PlanBlock(BaseModel):
    kind: Literal["event", "task"]
    id: int
    title: str
    start: NaiveDatetime
    end: NaiveDatetime
    change: str | None = None


class PlanOut(BaseModel):
    id: int | None = None  # None when there is nothing to apply
    title: str
    summary: str
    reason: str
    moves: list[PlanMove] = []
    left: list[PlanLeft] = []
    current: list[PlanBlock] = []
    proposed: list[PlanBlock] = []
