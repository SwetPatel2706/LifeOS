"""LifeOS over MCP: the same tools, and the same approvals."""

import asyncio
import json

import pytest
from mcp import Client
from mcp.types import ElicitResult

from app.agent.tools import ACTIONS
from app.mcp_server import build
from tests.test_tasks import add, get, titles, today


class Host:
    """An app that connects to LifeOS, and its user who answers the questions."""

    def __init__(self, action="accept", approve=True, mode="auto", can_ask=True):
        self.asked = []
        self.answer = ElicitResult(
            action=action, content={"approve": approve} if action == "accept" else None
        )
        self.options = {"mode": mode}
        if can_ask:
            self.options["elicitation_callback"] = self._ask

    async def _ask(self, context, params):
        self.asked.append(params.message)
        return self.answer

    def call(self, *calls):
        async def go():
            async with Client(build(), **self.options) as client:
                return [await client.call_tool(name, args) for name, args in calls]

        return asyncio.run(go())


def data(result):
    assert not result.is_error, result.content
    return json.loads(result.content[0].text)


def test_every_tool_is_offered_with_its_arguments(client):
    async def go():
        async with Client(build()) as host:
            return (await host.list_tools()).tools

    found = {tool.name: tool.input_schema for tool in asyncio.run(go())}
    assert set(found) == set(ACTIONS)
    for name, schema in found.items():
        assert set(schema.get("properties", {})) == set(ACTIONS[name].args.model_fields)
    assert found["create_task"]["required"] == ["title"]


def test_a_small_change_runs_and_can_be_undone(client):
    host = Host()
    result = data(host.call(("create_task", {"title": "Milk", "due_date": today(client)}))[0])
    assert host.asked == [] and titles(client, view="all") == ["Milk"]
    entry = client.get("/api/activity").json()[0]
    assert entry["actor"] == "ai"
    client.post(f"/api/activity/{result['change_set_id']}/undo", json={"force": False})
    assert titles(client, view="all") == []


@pytest.mark.parametrize("mode", ["auto", "legacy"])
def test_a_delete_asks_first(client, mode):
    task = add(client, "Milk")["id"]
    call = ("delete_task", {"task_id": task})
    for answer in ({"approve": False}, {"action": "decline"}, {"action": "cancel"}):
        host = Host(mode=mode, **answer)
        assert "rejected" in data(host.call(call)[0])
        assert host.asked == ["Delete the task “Milk”?"]
        assert titles(client, view="all") == ["Milk"]
    data(Host(mode=mode).call(call)[0])
    assert titles(client, view="all") == []


@pytest.mark.parametrize("mode", ["auto", "legacy"])
def test_without_a_way_to_ask_nothing_is_written(client, mode):
    task = add(client, "Milk")["id"]
    try:
        result = Host(mode=mode, can_ask=False).call(("delete_task", {"task_id": task}))[0]
        assert result.is_error
    except Exception as error:  # the client may raise instead
        assert "licitation" in repr(error) or "licitation" in str(error.__dict__)
    assert titles(client, view="all") == ["Milk"]


def test_the_third_edit_asks(client):
    ids = [add(client, title)["id"] for title in ("One", "Two", "Three")]
    host = Host(approve=False)
    host.call(*(("update_task", {"task_id": i, "priority": "high"}) for i in ids))
    assert len(host.asked) == 1 and "“Three”" in host.asked[0]
    assert [get(client, i)["priority"] for i in ids] == ["high", "high", "none"]


def test_ask_before_every_change_is_respected(client):
    client.patch("/api/settings", json={"ask_every_change": True})
    host = Host(approve=False)
    host.call(("create_task", {"title": "Milk"}))
    assert len(host.asked) == 1 and titles(client, view="all") == []


def test_wrong_arguments_are_explained(client):
    missing, wrong = Host().call(
        ("complete_task", {"task_id": 99}), ("create_task", {"title": "Milk", "due_date": "soon"})
    )
    assert missing.is_error and "does not exist" in missing.content[0].text
    assert wrong.is_error and titles(client, view="all") == []
