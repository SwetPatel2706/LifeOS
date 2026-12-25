"""Compares the dates in a tool call with the days the user named.

A small model often puts "Tuesday" on the Tuesday a week later. The user's own words are checked
in code instead. A call with another day goes back once, with the right date. If the model sends
the same date again the user decides on a card, because they can mean a day in words that are not
understood here.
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

COUNTS = {"a": 1, "an": 1, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6}
COUNTS |= {"seven": 7, "eight": 8, "nine": 9, "ten": 10, "couple of": 2, "a couple of": 2}
COUNT = r"(\d{1,2}|" + "|".join(sorted(COUNTS, key=len, reverse=True)) + ")"
MONTH = "|".join(sorted(MONTHS, key=len, reverse=True))
NUMBER = r"(\d{1,2})(?:st|nd|rd|th)?"

# Words that move the day by something not known here. Then there is nothing to compare with.
UNCLEAR = re.compile(
    r"\b(every|each|last|previous|following|agle|pichle|fortnight|months?)\b"
    r"|\bnext (week|year|few|couple|\d+)\b"
    r"|\b(days?|weeks?) (later|earlier|prior)\b"
    rf"|\bby {COUNT} (days?|weeks?)\b"
)
# "in 3 days", "3 days from now", "3 din baad"
AHEAD = re.compile(
    rf"\b(?:in|after) {COUNT} (day|week)s?\b"
    rf"|\b{COUNT} (day|week)s? from (?:now|today)\b"
    rf"|\b{COUNT} (din) (?:baad|me|mein)\b"
)
DAY_MONTH = re.compile(rf"\b(?:{NUMBER}(?: of)? ({MONTH})|({MONTH}) {NUMBER})\b")
# "the day before §0", also with a few words between, or with the day said earlier. §0 is the
# first day found, §1 the second.
BESIDE = re.compile(
    rf"\b(?:{COUNT} )?(day|evening|night|week)s? (before|after)\b(?:((?: \w+){{0,5}}?) §(\d+))?"
)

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


def _length(count: str | None, unit: str) -> timedelta:
    number = COUNTS.get(count, 0) or int(count) if count else 1
    return timedelta(days=number * (7 if unit == "week" else 1))


def named_days(words: str, today: date) -> dict[date, str]:
    """The days in the user's words. Empty if there are none, or they cannot be worked out."""
    text = " ".join(re.sub(r"[^\w\s]", " ", words.lower()).split())
    if UNCLEAR.search(text):
        return {}
    # Each mention: its words, and the days it can mean.
    found: list[tuple[str, set[date]]] = []

    def mark(said: str, days: set[date]) -> str:
        found.append((said, days))
        return f"§{len(found) - 1}"

    def ahead(match: re.Match[str]) -> str:
        count, unit = [group for group in match.groups() if group]
        return mark(match[0], {today + _length(count, unit)})

    def day_month(match: re.Match[str]) -> str:
        number, month = match[1] or match[4], match[2] or match[3]
        day = _next(int(number), MONTHS[month], today)
        return mark(match[0], {day}) if day else match[0]

    text = text.replace("day after tomorrow", mark("day after tomorrow", {today + timedelta(2)}))
    text = DAY_MONTH.sub(day_month, AHEAD.sub(ahead, text))
    spoken: list[str] = []
    for word in text.split():
        near = get_close_matches(word, LONG_WORDS, 1, 0.85) if len(word) > 5 else []
        meant = near[0] if near else word
        if meant in NEAR:
            word = mark(word, {today + timedelta(days=NEAR[meant])})
        elif meant in WEEKDAYS or meant in SHORT_DAYS:
            weekday = SHORT_DAYS[meant] if meant in SHORT_DAYS else WEEKDAYS.index(meant)
            wait = timedelta(days=(weekday - today.weekday()) % 7)
            days = {today + wait}
            # Today or a week from now, and the first or the second one: both are possible.
            if after_next := bool(spoken) and spoken[-1] == "next":
                word = f"next {word}"
                spoken.pop()
            if after_next or not wait:
                days.add(today + wait + timedelta(days=7))
            word = mark(word, days)
        spoken.append(word)
    text = " ".join(spoken)

    used = {int(number) for number in re.findall(r"§(\d+)", text)}
    for match in BESIDE.finditer(text):
        count, unit, side, between, at = match.groups()
        move = _length(count, unit) * (-1 if side == "before" else 1)
        if at is None:  # "exam on Friday, remind me the day before"
            earlier = re.findall(r"§(\d+)", text[: match.start()])
            if not earlier:
                continue
            at = earlier[-1]
        elif not between:  # "the day before Friday" does not mean Friday itself
            used.discard(int(at))
        said, days = found[int(at)]
        used.add(len(found))
        found.append((f"{unit} {side} {said}", {day + move for day in days}))
    return {
        day: said
        for index, (said, days) in enumerate(found)
        if index in used
        for day in days
        if day >= today
    }


def _day(value: Any) -> date | None:
    try:
        return datetime.fromisoformat(value).date()
    except (TypeError, ValueError):
        return None  # the tool itself says what is wrong with it


def wrong_days(args: dict[str, Any], named: dict[date, str]) -> dict[str, str]:
    """The fields with a day the user did not name, and their values."""
    if not named:
        return {}
    first, last = _day(args.get("start")), _day(args.get("end"))
    if first and last and not any(first <= day <= last for day in named):
        return {"start": args["start"], "end": args["end"]}
    days = {name: _day(args.get(name)) for name in MOMENTS}
    return {name: args[name] for name, day in days.items() if day and day not in named}


def spelled(named: dict[date, str]) -> str:
    return ", ".join(f'"{said}" is {day:%A} {day}' for day, said in sorted(named.items()))


def correction(tool: str, wrong: dict[str, str], named: dict[date, str]) -> str:
    if len(named) > 1:
        return (
            f"Not done. {', '.join(wrong)} is not a day the user named: {spelled(named)}. "
            f"Call {tool} again with the right one."
        )
    [day] = named
    right = ", ".join(f"{name}={day}{value[10:]}" for name, value in wrong.items())
    return f"Not done. The user said {spelled(named)}. Call {tool} again with {right}."
