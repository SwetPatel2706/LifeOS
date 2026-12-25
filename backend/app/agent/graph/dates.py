"""Compares the dates in a tool call with the days the user named.

A small model often puts "Tuesday" on the Tuesday a week later. The user's own words are checked
in code instead. A call with another day goes back once, with the right date. If the model sends
the same date again it is accepted, because the user can mean a day without naming it, as in
"the day before my exam on Friday".
"""

import calendar
import re
from datetime import date, datetime, timedelta
from difflib import get_close_matches
from typing import Any

WEEKDAYS = [name.lower() for name in calendar.day_name]
SHORT_DAYS = {"mon": 0, "tue": 1, "tues": 1, "wed": 2, "thu": 3, "thur": 3, "thurs": 3, "fri": 4}
MONTHS = {name.lower(): number for number, name in enumerate(calendar.month_name) if name}
MONTHS |= {name.lower(): number for number, name in enumerate(calendar.month_abbr) if name}
MONTHS["sept"] = 9
# The Hindi words are common in requests that are otherwise English. For a plan, "kal" is tomorrow.
NEAR = {"today": 0, "tonight": 0, "aaj": 0, "tomorrow": 1, "kal": 1, "parso": 2, "parson": 2}
LONG_WORDS = [*WEEKDAYS, "tomorrow"]

# Words that move the day away from the one that is named. Then there is nothing to compare with.
SHIFTED = re.compile(
    r"\b(days?|weeks?|months?|fortnight|evening|night) (before|after|later|earlier|prior|from)\b"
    r"|\b(next|coming|following|last|previous|every|each|agle|pichle)\b"
    r"|\bin (a|an|\w+) (days?|weeks?|months?)\b"
)
MONTH = "|".join(sorted(MONTHS, key=len, reverse=True))
NUMBER = r"(\d{1,2})(?:st|nd|rd|th)?"
DAY_MONTH = re.compile(rf"\b(?:{NUMBER}(?: of)? ({MONTH})|({MONTH}) {NUMBER})\b")

# When something happens. The end of an event may be after midnight, so it is not here.
MOMENTS = ("due_date", "planned_date", "start_at", "remind_at")


def _next(number: int, month: int, today: date) -> date | None:
    for year in range(today.year, today.year + 5):  # 29 February needs a leap year
        try:
            day = date(year, month, number)
        except ValueError:
            continue
        if day >= today:
            return day
    return None


def named_days(words: str, today: date) -> dict[date, str]:
    """The days in the user's words. Empty if there are none, or they are only a reference."""
    text = " ".join(re.sub(r"[^\w\s]", " ", words.lower()).split())
    found: dict[date, str] = {}
    if "day after tomorrow" in text:
        found[today + timedelta(days=2)] = "day after tomorrow"
        text = text.replace("day after tomorrow", " ")
    if SHIFTED.search(text):
        return {}
    for match in DAY_MONTH.finditer(text):
        number, month = match[1] or match[4], match[2] or match[3]
        if day := _next(int(number), MONTHS[month], today):
            found[day] = match[0]
    for word in text.split():
        near = get_close_matches(word, LONG_WORDS, 1, 0.85) if len(word) > 5 else []
        meant = near[0] if near else word
        if meant in NEAR:
            found[today + timedelta(days=NEAR[meant])] = word
        elif meant in WEEKDAYS or meant in SHORT_DAYS:
            weekday = SHORT_DAYS[meant] if meant in SHORT_DAYS else WEEKDAYS.index(meant)
            ahead = (weekday - today.weekday()) % 7
            found[today + timedelta(days=ahead)] = word
            if ahead == 0:  # today or a week from now: both are possible
                found[today + timedelta(days=7)] = word
    return found


def _day(value: Any) -> date | None:
    try:
        return datetime.fromisoformat(value).date()
    except (TypeError, ValueError):
        return None  # the tool itself says what is wrong with it


def wrong_day(args: dict[str, Any], named: dict[date, str]) -> tuple[str, str] | None:
    """The first field with a day the user did not name, and its value."""
    if not named:
        return None
    first, last = _day(args.get("start")), _day(args.get("end"))
    if first and last and not any(first <= day <= last for day in named):
        return "start", args["start"]
    for name in MOMENTS:
        day = _day(args.get(name))
        if day and day not in named:
            return name, args[name]
    return None


def correction(field: str, value: str, named: dict[date, str]) -> str:
    said = ", ".join(f'"{word}" is {day:%A} {day}' for day, word in sorted(named.items()))
    return f"Not done. {field} was {value}, but the user said: {said}. Call again with that date."
