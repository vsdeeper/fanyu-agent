from app import schemas

from tests.helpers import create_entry


def test_too_many_assets(client):
    count = schemas.MAX_ASSETS + 1
    res = create_entry(
        client,
        message_id="m8",
        files=[("files", (f"{i}.png", b"x", "image/png")) for i in range(count)],
        assets=[
            {"kind": "image", "fileName": f"{i}.png", "mediaType": "image/png"} for i in range(count)
        ],
    )
    assert res.status_code == 400
    assert res.json()["detail"] == "too_many_assets"


def test_health(client):
    body = client.get("/health").json()
    assert body["ok"] is True and body["modelReady"] is True


def test_search_empty_query(client):
    assert client.post("/search", json={"query": ""}).status_code == 422
