from app import fulltext


def test_query_tokens_drop_stopwords():
    assert fulltext.query_tokens("怎么样") == []
    assert fulltext.query_tokens("这个怎么样？") == []
    assert "怎么样" not in fulltext.query_tokens("宋代怎么样")


def test_query_tokens_keep_content_words():
    tokens = fulltext.query_tokens("宋代商业很繁荣")
    joined = "".join(tokens)
    assert "宋" in joined
    assert "商业" in joined or "繁荣" in joined


def test_tokenize_drops_punctuation_only():
    assert fulltext.tokenize("，。！") == []
