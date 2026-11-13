from tests.helpers import create_entry


def test_image_and_document_are_searchable(client):
    res = create_entry(
        client,
        message_id="m2",
        content="",
        files=[
            ("files", ("a.png", b"img", "image/png")),
            ("files", ("DESIGN.md", "# 设计系统\n\n主色调为墨绿色，圆角 8px".encode(), "text/markdown")),
        ],
        assets=[
            {"kind": "image", "fileName": "a.png", "mediaType": "image/png", "description": "一只橘猫的海报"},
            {"kind": "document", "fileName": "DESIGN.md", "mediaType": "text/markdown"},
        ],
    )
    entry = res.json()["entry"]
    image_hits = client.post("/search", json={"query": "橘猫"}).json()["hits"]
    assert image_hits[0]["sourceKind"] == "image"
    doc_hits = client.post("/search", json={"query": "墨绿色"}).json()["hits"]
    assert doc_hits[0]["sourceKind"] == "document"

    doc = next(a for a in entry["assets"] if a["kind"] == "document")
    file_res = client.get(f"/entries/{entry['id']}/assets/{doc['id']}")
    assert file_res.status_code == 200
    assert "attachment" in file_res.headers["content-disposition"]


def test_search_ignores_content_free_and_weak_matches(client):
    create_entry(client, message_id="q1", content="这个角度不容易违规吧", question="")
    create_entry(
        client,
        message_id="q2",
        content="两个配色版本都已生成：暖橙版和奶油版，戴瓜皮帽、八字胡",
        question="",
    )
    create_entry(client, message_id="q3", content="宋代商业很繁荣，汴京人口过百万", question="")

    for query in ["怎么样", "好不好", "这个怎么样？"]:
        assert client.post("/search", json={"query": query}).json()["hits"] == [], query

    hits = client.post("/search", json={"query": "配色方案"}).json()["hits"]
    assert [h["entry"]["messageId"] for h in hits] == ["q2"]

    hits = client.post("/search", json={"query": "宋朝经济"}).json()["hits"]
    assert hits and hits[0]["entry"]["messageId"] == "q3"
