from httpx import AsyncClient

URL = "https://93.184.216.34/hook"


async def _register(client: AsyncClient, **values: object) -> dict:
    response = await client.post("/api/v1/webhooks", json={"url": URL, **values})
    assert response.status_code == 200
    return response.json()["data"]


async def test_register_and_list(client: AsyncClient) -> None:
    hook = await _register(client, name="new-hook", events=["gate_pending"])
    listed = (await client.get("/api/v1/webhooks")).json()["data"]
    assert listed == [hook]
    assert hook["active"] is True


async def test_name_is_filled_in(client: AsyncClient) -> None:
    hook = await _register(client)
    assert hook["name"] == f"webhook-{hook['id']}"


async def test_other_ids_stay_after_delete(client: AsyncClient) -> None:
    first, second = await _register(client), await _register(client)
    await client.delete(f"/api/v1/webhooks/{first['id']}")
    listed = (await client.get("/api/v1/webhooks")).json()["data"]
    assert [hook["id"] for hook in listed] == [second["id"]]


async def test_toggle(client: AsyncClient) -> None:
    hook = await _register(client)
    toggled = (await client.patch(f"/api/v1/webhooks/{hook['id']}/toggle")).json()["data"]
    assert toggled["active"] is False


async def test_unknown_id_is_404(client: AsyncClient) -> None:
    assert (await client.delete("/api/v1/webhooks/1")).status_code == 404


async def test_private_address_and_unknown_event_are_refused(client: AsyncClient) -> None:
    for body in ({"url": "http://127.0.0.1/x"}, {"url": URL, "events": ["nope"]}):
        assert (await client.post("/api/v1/webhooks", json=body)).status_code == 422
