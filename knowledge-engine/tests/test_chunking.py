from app import chunking


def test_chunk_text_splits_long_text():
    chunks = chunking.chunk_text("甲" * 1000, size=400, overlap=50)
    assert len(chunks) == 3
    assert all(len(c) <= 400 for c in chunks)


def test_chunk_text_empty():
    assert chunking.chunk_text("   ") == []
